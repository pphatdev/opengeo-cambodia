import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { etag } from "hono/etag";

import { config } from "./config.ts";
import { AdminStore } from "./data/store.ts";
import {
    adminRateLimiter,
    chatRateLimiter,
    createBotShield,
    globalRateLimiter,
} from "./middleware/rate-limiter.ts";
import { adminRoutes } from "./routes/admin.routes.ts";
import { boundariesRoutes } from "./routes/boundaries.routes.ts";
import { chatRoutes } from "./routes/chat.routes.ts";
import { geocodeRoutes } from "./routes/geocode.routes.ts";
import { healthRoutes } from "./routes/health.routes.ts";
import { APP_VERSION } from "./version.ts";

export const app = new Hono();

function resolveAppDir(): string {
    try {
        if (typeof import.meta !== "undefined" && import.meta && import.meta.url) {
            return path.dirname(fileURLToPath(import.meta.url));
        }
    } catch {
        // Edge / Cloudflare Workers runtime
    }
    return "";
}

const currentDir = resolveAppDir();
const rootDir = currentDir ? path.resolve(currentDir, "..") : "";
// React web app build output (`deno task build:web` → dist/client). Served by Cloudflare Workers Assets in production.
const clientDir = rootDir ? path.resolve(rootDir, "dist", "client") : "";
const spaHtmlPath = clientDir ? path.join(clientDir, "index.html") : "";
const llmsTxtPath = rootDir ? path.resolve(rootDir, "llms.txt") : "";
const llmsFullTxtPath = rootDir ? path.resolve(rootDir, "llms-full.txt") : "";
const publicDir = (rootDir && typeof fs?.existsSync === "function" && fs.existsSync(path.resolve(rootDir, "public")))
    ? path.resolve(rootDir, "public")
    : (currentDir ? path.resolve(currentDir, "..", "public") : "");

// Auto-sync reference logo assets if available
if (rootDir && typeof fs?.existsSync === "function") {
    try {
        const khmerDatetimeLogoDir = path.resolve(
            rootDir,
            "..",
            "..",
            "labs",
            "libs",
            "kfe",
            "khmer-datetime.pphat.me",
            "public",
            "logo",
        );
        const localLogoDir = path.join(publicDir, "logo");
        if (!fs.existsSync(localLogoDir) && fs.existsSync(khmerDatetimeLogoDir)) {
            fs.mkdirSync(localLogoDir, { recursive: true });
            fs.cpSync(khmerDatetimeLogoDir, localLogoDir, { recursive: true });
        }
    } catch {
        // Non-blocking fallback
    }
}

let cachedSpaHtml: string | null = null;
function getSpaHtml(): string {
    if (config.nodeEnv === "production" && cachedSpaHtml) {
        return cachedSpaHtml;
    }
    if (spaHtmlPath && typeof fs?.existsSync === "function" && fs.existsSync(spaHtmlPath)) {
        const content = fs.readFileSync(spaHtmlPath, "utf-8");
        if (config.nodeEnv === "production") cachedSpaHtml = content;
        return content;
    }
    return "<!DOCTYPE html><html><body style=\"font-family:system-ui;padding:24px\"><h1>OpenGeo Cambodia</h1>"
        + "<p>The web app hasn't been built. Run <code>deno task build:web</code>, or <code>deno task dev:web</code> for live development.</p>"
        + "<p>The API is available at <a href=\"/api/info\">/api/info</a>.</p></body></html>";
}

/**
 * Social share covers (og:image / twitter:image) per page, in public/cover/.
 * Link-preview crawlers don't run JS, so these must be in the server-rendered HTML.
 * Keep in sync with web/src/lib/covers.ts.
 */
const SEO_COVERS = {
    home: { path: "/cover/home.webp", width: 1900, height: 1079, alt: "OpenGeo Cambodia — free open API for Cambodia's administrative geography" },
    docs: { path: "/cover/doc.webp", width: 1901, height: 1078, alt: "OpenGeo Cambodia API documentation" },
    map: { path: "/cover/map.webp", width: 1906, height: 1079, alt: "Interactive map of Cambodia province, district and commune boundaries" },
} as const;

type SeoPage = keyof typeof SEO_COVERS;

function pageFor(reqPath: string): SeoPage {
    if (reqPath === "/docs" || reqPath.startsWith("/docs/")) return "docs";
    if (reqPath === "/map" || reqPath === "/map/") return "map";
    return "home";
}

function escAttr(s: string): string {
    return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/**
 * Server-rendered page summary (h1, intro, key facts, internal links) placed inside #root
 * so search engines see real content and links in the initial HTML, before React mounts.
 */
function renderSeoShell(isKm: boolean, title: string, desc: string, page: SeoPage): string {
    const q = isKm ? "?lang=km" : "";
    const pagePath = page === "home" ? "/" : `/${page}`;
    const nav = isKm
        ? [["/", "ទំព័រដើម"], ["/docs", "ឯកសារ"], ["/map", "ផែនទី"]]
        : [["/", "Home"], ["/docs", "API Documentation"], ["/map", "Boundaries Map"]];
    const facts = isKm
        ? ["២៥ រាជធានី-ខេត្ត", "២១០ ក្រុង-ស្រុក-ខណ្ឌ", "១,៦៦១ ឃុំ-សង្កាត់", "១៤,៥៧៦ ភូមិ"]
        : ["25 provinces", "210 districts", "1,661 communes", "14,576 villages"];

    const links = nav
        .map(([href, label]) => `<li><a href="${href}${q}">${escAttr(label)}</a></li>`)
        .join("");

    return `<main style="max-width:760px;margin:0 auto;padding:48px 16px;font-family:system-ui,sans-serif;line-height:1.6">`
        + `<h1>${escAttr(title)}</h1>`
        + `<p>${escAttr(desc)}</p>`
        + `<ul>${facts.map((f) => `<li>${f}</li>`).join("")}</ul>`
        + `<nav aria-label="OpenGeo Cambodia"><ul>${links}`
        + `<li><a href="https://github.com/pphatdev/opengeo-cambodia">GitHub</a></li>`
        + `<li><a href="${pagePath}${isKm ? "" : "?lang=km"}" hreflang="${isKm ? "en" : "km"}">${isKm ? "English" : "ភាសាខ្មែរ"}</a></li></ul></nav>`
        + (page === "docs" ? renderDocsOutline(isKm) : renderProvinceList(isKm))
        + `</main>`;
}

/** The 25 provinces with Khmer and English names and NCDD codes (home and map pages). */
function renderProvinceList(isKm: boolean): string {
    const items = AdminStore.getInstance().getProvinces().map((p) => {
        const name = isKm ? `${p.name_km} (${p.name_en})` : `${p.name_en} (${p.name_km})`;
        return `<li>${escAttr(name)} — ${p.code}</li>`;
    });
    const heading = isKm ? "រាជធានី-ខេត្តទាំង ២៥ និងលេខកូដ NCDD" : "Provinces of Cambodia and their NCDD codes";
    return `<h2>${heading}</h2><ul>${items.join("")}</ul>`;
}

/** Chapter links for /docs. Ids and labels match web/src/pages/docs/outline.ts and the docs.nav* messages. */
const DOCS_CHAPTERS: [id: string, en: string, km: string][] = [
    ["introduction", "Introduction", "សេចក្តីផ្តើម"],
    ["quickstart", "Quickstart", "ចាប់ផ្តើមរហ័ស"],
    ["concepts", "Levels & codes", "កម្រិត និងលេខកូដ"],
    ["responses", "Responses & errors", "ចម្លើយតប និងកំហុស"],
    ["rate-limits", "Rate limits & caching", "ដែនកំណត់ និង Cache"],
    ["best-practices", "Best practices", "ការអនុវត្តល្អបំផុត"],
    ["downloads", "Downloads", "ទាញយក"],
    ["llms", "LLMs & tooling", "LLM និងឧបករណ៍"],
    ["source", "Data source & license", "ប្រភពទិន្នន័យ និងអាជ្ញាប័ណ្ណ"],
];
const DOCS_ENDPOINTS = [
    "/api/admin/provinces",
    "/api/admin/provinces/:id/districts",
    "/api/admin/districts/:id/communes",
    "/api/admin/communes/:id/villages",
    "/api/admin/search?q=:query",
    "/api/boundaries/provinces",
    "/api/boundaries/districts?province_code=:code",
    "/api/boundaries/communes?district_code=:code",
    "/api/geocode/reverse?lat=:lat&lon=:lon",
    "/api/geocode/search?q=:query",
];

function renderDocsOutline(isKm: boolean): string {
    const chapters = DOCS_CHAPTERS
        .map(([id, en, km]) => `<li><a href="#${id}">${escAttr(isKm ? km : en)}</a></li>`)
        .join("");
    const endpoints = DOCS_ENDPOINTS.map((e) => `<li><code>GET ${escAttr(e)}</code></li>`).join("");
    return `<h2>${isKm ? "មាតិកា" : "Contents"}</h2><ul>${chapters}</ul>`
        + `<h2>${isKm ? "Endpoint សំខាន់ៗ" : "Main endpoints"}</h2><ul>${endpoints}</ul>`;
}

/** Breadcrumb and page entity for /docs and /map, linked to the site graph in web/index.html. */
function renderPageJsonLd(page: SeoPage, isKm: boolean, title: string, desc: string, canonical: string): string {
    const site = "https://opengeo-cambodia.pphat.me/";
    const crumb = page === "docs" ? (isKm ? "ឯកសារ API" : "API Documentation") : (isKm ? "ផែនទី" : "Boundaries Map");
    const graph = [
        {
            "@type": page === "docs" ? "TechArticle" : "WebPage",
            "@id": `${canonical}#webpage`,
            url: canonical,
            ...(page === "docs" ? { headline: title } : {}),
            name: title,
            description: desc,
            inLanguage: isKm ? "km" : "en",
            image: `https://opengeo-cambodia.pphat.me${SEO_COVERS[page].path}`,
            isPartOf: { "@id": `${site}#website` },
            about: { "@id": page === "docs" ? `${site}#webapi` : `${site}#dataset` },
            publisher: { "@id": `${site}#organization` },
        },
        {
            "@type": "BreadcrumbList",
            itemListElement: [
                { "@type": "ListItem", position: 1, name: "OpenGeo Cambodia", item: isKm ? `${site}?lang=km` : site },
                { "@type": "ListItem", position: 2, name: crumb, item: canonical },
            ],
        },
    ];
    const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
    return `<script type="application/ld+json">${json}</script>`;
}

function renderSeoHtml(rawHtml: string, reqPath: string, lang = "en", status: 200 | 404 = 200): string {
    const isKm = lang === "km";
    const page = pageFor(reqPath);

    // 1. Set <html> language attribute
    let out = rawHtml.replace(/<html(?:\s+lang="[^"]*")?([^>]*)>/, `<html lang="${isKm ? "km" : "en"}"$1>`);

    // 2. Set OpenGraph locale
    if (isKm) {
        out = out
            .replace(/<meta property="og:locale" content="[^"]*">/, '<meta property="og:locale" content="km_KH">')
            .replace(/<meta property="og:locale:alternate" content="[^"]*">/, '<meta property="og:locale:alternate" content="en_US">');
    } else {
        out = out
            .replace(/<meta property="og:locale" content="[^"]*">/, '<meta property="og:locale" content="en_US">')
            .replace(/<meta property="og:locale:alternate" content="[^"]*">/, '<meta property="og:locale:alternate" content="km_KH">');
    }

    let title = isKm
        ? "OpenGeo Cambodia — API បើកចំហសម្រាប់ភូមិសាស្ត្ររដ្ឋបាលកម្ពុជា"
        : "OpenGeo Cambodia — Open API for Cambodia's Administrative Geography";
    let desc = isKm
        ? "API ឥតគិតថ្លៃ និងមិនត្រូវការ API key សម្រាប់ភូមិសាស្ត្ររដ្ឋបាលកម្ពុជា៖ ២៥ រាជធានី-ខេត្ត, ២១០ ក្រុង-ស្រុក-ខណ្ឌ, ១,៦៦១ ឃុំ-សង្កាត់ និង ១៤,៥៧៦ ភូមិ ជាមួយលេខកូដផ្លូវការ ឈ្មោះខ្មែរ-អង់គ្លេស និងព្រំប្រទល់ GeoJSON។"
        : "Free, keyless REST API for Cambodia's administrative geography: 25 provinces, 210 districts, 1,661 communes and 14,576 villages with official NCDD codes, Khmer & English names, GeoJSON boundaries and geocoding.";
    let baseCanonical = "https://opengeo-cambodia.pphat.me/";

    if (status === 404) {
        title = isKm ? "រកមិនឃើញទំព័រ — OpenGeo Cambodia" : "Page not found — OpenGeo Cambodia";
        desc = isKm
            ? "មិនមានទំព័រដែលលោកអ្នកកំពុងស្វែងរកនៅលើ OpenGeo Cambodia ឡើយ។"
            : "The requested page does not exist on OpenGeo Cambodia.";
    } else if (page === "docs") {
        title = isKm
            ? "ឯកសារ API — OpenGeo Cambodia"
            : "Cambodia Geography API Documentation — OpenGeo Cambodia";
        desc = isKm
            ? "ឯកសារបច្ចេកទេសសម្រាប់អ្នកអភិវឌ្ឍន៍ ឧទាហរណ៍ផ្ទាល់ដែលអាចកែសម្រួលបាន គំរូទិន្នន័យ JSON កម្រិតកំណត់សំណើ និងកូអរដោនេព្រំប្រទល់ GeoJSON នៃឋានានុក្រមរដ្ឋបាល ៤ កម្រិតនៅកម្ពុជា។"
            : "Developer documentation with live, editable examples, JSON schemas, rate limits, and GeoJSON boundary specifications for Cambodia's 4-tier administrative hierarchy.";
        baseCanonical = "https://opengeo-cambodia.pphat.me/docs";
    } else if (page === "map") {
        title = isKm
            ? "ផែនទីព្រំប្រទល់កម្ពុជា — OpenGeo Cambodia"
            : "Cambodia Province & District Boundaries Map — OpenGeo Cambodia";
        desc = isKm
            ? "ផែនទីអន្តរកម្មនៃព្រំប្រទល់ខេត្ត ស្រុក និងឃុំនៅកម្ពុជា លើផែនទី OpenStreetMap ផ្កាយរណប ឬសណ្ឋានដី ជាមួយការស្វែងរកតំបន់តាមការចុច GPS ឬកូអរដោនេ។"
            : "Interactive map of Cambodia province, district and commune boundaries over OpenStreetMap, satellite or terrain basemaps, with point-in-polygon lookup by click, GPS or coordinates.";
        baseCanonical = "https://opengeo-cambodia.pphat.me/map";
    }

    const hrefEn = baseCanonical;
    const hrefKm = `${baseCanonical}?lang=km`;
    const canonical = isKm ? hrefKm : hrefEn;

    if (status === 404) {
        // An error page must not claim to be the home page: drop canonical, hreflang and og:url
        out = out
            .replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="noindex, nofollow">')
            .replace(/\s*<link rel="canonical" href="[^"]*">/, "")
            .replace(/\s*<link rel="alternate" hreflang="[^"]*" href="[^"]*">/g, "")
            .replace(/\s*<meta property="og:url" content="[^"]*">/, "");
    } else {
        // Crawlable text inside #root: without it the HTML body is empty until JS runs.
        // createRoot() replaces it on mount, so users only see it for a moment.
        out = out.replace('<div id="root"></div>', `<div id="root">${renderSeoShell(isKm, title, desc, page)}</div>`);
        if (page !== "home") {
            out = out.replace("</head>", `${renderPageJsonLd(page, isKm, title, desc, canonical)}\n</head>`);
        }
    }

    const cover = SEO_COVERS[page];
    const titleAttr = escAttr(title);
    const descAttr = escAttr(desc);
    const coverUrl = `https://opengeo-cambodia.pphat.me${cover.path}`;
    const coverAlt = escAttr(cover.alt);

    return out
        .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${coverUrl}">`)
        .replace(/<meta property="og:image:width" content="[^"]*">/, `<meta property="og:image:width" content="${cover.width}">`)
        .replace(/<meta property="og:image:height" content="[^"]*">/, `<meta property="og:image:height" content="${cover.height}">`)
        .replace(/<meta property="og:image:alt" content="[^"]*">/, `<meta property="og:image:alt" content="${coverAlt}">`)
        .replace(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${coverUrl}">`)
        .replace(/<meta name="twitter:image:alt" content="[^"]*">/, `<meta name="twitter:image:alt" content="${coverAlt}">`)
        .replace(/<title>[^<]*<\/title>/, `<title>${titleAttr}</title>`)
        .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${canonical}">`)
        .replace(/<link rel="alternate" hreflang="en" href="[^"]*">/, `<link rel="alternate" hreflang="en" href="${hrefEn}">`)
        .replace(/<link rel="alternate" hreflang="km" href="[^"]*">/, `<link rel="alternate" hreflang="km" href="${hrefKm}">`)
        .replace(/<link rel="alternate" hreflang="x-default" href="[^"]*">/, `<link rel="alternate" hreflang="x-default" href="${hrefEn}">`)
        .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${descAttr}">`)
        .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${titleAttr}">`)
        .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${descAttr}">`)
        .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${canonical}">`)
        .replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${titleAttr}">`)
        .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${descAttr}">`);
}

/** Serve the React app shell from Workers Assets when deployed, or from dist/client in Node. */
async function serveSpa(c: Context, status: 200 | 404 = 200): Promise<Response> {
    const langParam = c.req.query("lang");
    // Canonicalize ?lang=en to the clean URL (301 Permanent Redirect) so Google doesn't flag
    // ?lang=en as an "Alternate page with proper canonical tag"
    if (langParam === "en" && status === 200) {
        const cleanUrl = new URL(c.req.url);
        cleanUrl.searchParams.delete("lang");
        const target = cleanUrl.pathname + (cleanUrl.search || "");
        return c.redirect(target, 301);
    }

    const lang = langParam || "en";
    c.header("Content-Language", lang === "km" ? "km" : "en");
    // Preview deployments are copies of the production site: keep them out of search results
    if (new URL(c.req.url).hostname.endsWith(".workers.dev")) c.header("X-Robots-Tag", "noindex, nofollow");
    const assets = (c.env as { ASSETS?: { fetch: (req: Request) => Promise<Response> } } | undefined)?.ASSETS;
    if (assets) {
        const res = await assets.fetch(new Request(new URL("/index.html", c.req.url)));
        if (res.ok) {
            const html = await res.text();
            return c.html(renderSeoHtml(html, c.req.path, lang, status), status);
        }
    }
    return c.html(renderSeoHtml(getSpaHtml(), c.req.path, lang, status), status);
}

let cachedLlmsTxt: string | null = null;
function getLlmsTxt(): string {
    if (config.nodeEnv === "production" && cachedLlmsTxt) {
        return cachedLlmsTxt;
    }
    if (llmsTxtPath && typeof fs?.existsSync === "function" && fs.existsSync(llmsTxtPath)) {
        const content = fs.readFileSync(llmsTxtPath, "utf-8");
        if (config.nodeEnv === "production") cachedLlmsTxt = content;
        return content;
    }
    return "# OpenGeo Cambodia API\n> Documentation available at /api/info\n";
}

let cachedLlmsFullTxt: string | null = null;
function getLlmsFullTxt(): string {
    if (config.nodeEnv === "production" && cachedLlmsFullTxt) {
        return cachedLlmsFullTxt;
    }
    if (llmsFullTxtPath && typeof fs?.existsSync === "function" && fs.existsSync(llmsFullTxtPath)) {
        const content = fs.readFileSync(llmsFullTxtPath, "utf-8");
        if (config.nodeEnv === "production") cachedLlmsFullTxt = content;
        return content;
    }
    return "# OpenGeo Cambodia API - Full Reference\n> Documentation available at /api/info\n";
}

// 1. Essential HTTP Security Headers (OWASP Recommended)
app.use(
    "*",
    secureHeaders({
        xContentTypeOptions: "nosniff",
        xFrameOptions: "SAMEORIGIN",
        xXssProtection: "0",
        referrerPolicy: "strict-origin-when-cross-origin",
        strictTransportSecurity: "max-age=31536000; includeSubDomains; preload",
        contentSecurityPolicy: {
            defaultSrc: ["'self'"],
            scriptSrc: [
                "'self'",
                "'unsafe-inline'",
                "https://static.cloudflareinsights.com",
                // Official "Run in Postman" button (components/PostmanRunButton.tsx)
                "https://run.pstmn.io",
            ],
            styleSrc: [
                "'self'",
                "'unsafe-inline'",
                "https://fonts.googleapis.com",
            ],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            imgSrc: ["'self'", "data:", "https:", "blob:"],
            connectSrc: [
                "'self'",
                "https://opengeo-cambodia.pphat.me",
                "https://nominatim.openstreetmap.org",
                "https://cloudflareinsights.com",
            ],
        },
    }),
);

// 2. High-Performance Logging (Enabled in dev/debug, lightweight in production)
if (config.nodeEnv !== "production") {
    app.use("*", logger());
}

// 3. Automatic HTTP ETag generation & conditional request handling (304 Not Modified)
app.use("*", etag());

// 4. Hardened CORS Configuration (Supports ETag / If-None-Match / Mistral AI API key headers)
app.use(
    "*",
    cors({
        origin: "*",
        allowMethods: ["GET", "POST", "OPTIONS"],
        allowHeaders: [
            "Content-Type",
            "Accept",
            "If-None-Match",
            "User-Agent",
            "x-mistral-api-key",
            "Authorization",
        ],
        exposeHeaders: [
            "ETag",
            "X-Response-Time",
            "X-RateLimit-Limit",
            "X-RateLimit-Remaining",
            "X-RateLimit-Reset",
            "Retry-After",
            "CF-Cache-Status",
            "X-Cache",
        ],
        maxAge: 86400,
    }),
);

// 5. Bot Shield, Malicious Scanner Blocker & Exploit Trap
app.use("*", createBotShield());

// 5b. Search Engine Optimization: Exclude non-HTML APIs, health checks, machine specs, and data files from search indexing
app.use("*", async (c, next) => {
    await next();
    const p = c.req.path;
    if (
        p.startsWith("/api/") ||
        p === "/health" ||
        p === "/robots.txt" ||
        p === "/llms.txt" ||
        p === "/llms-full.txt" ||
        p === "/opengeo-cambodia.postman_collection.json" ||
        p === "/postman" ||
        p.startsWith("/data/") ||
        p.startsWith("/boundaries/")
    ) {
        c.header("X-Robots-Tag", "noindex, nofollow");
    }
});

// 6. Tiered Rate Limiting & Edge Caching
// Administrative and boundary routes: Dedicated 10,000 req/min/IP for immutable geographic datasets
app.use("/api/admin/*", adminRateLimiter);
app.use("/api/boundaries/*", adminRateLimiter);

// Rate limiting: AI Chat endpoint (60 req/min/IP)
app.use("/api/chat/*", chatRateLimiter);
app.use("/api/chat", chatRateLimiter);

// General rate limiter for non-admin API endpoints (e.g. /api/info, 5,000 req/min/IP)
app.use("/api/*", (c, next) => {
    if (
        c.req.path.startsWith("/api/admin/") ||
        c.req.path.startsWith("/api/geocode/") ||
        c.req.path.startsWith("/api/boundaries") ||
        c.req.path.startsWith("/api/chat")
    ) {
        return next();
    }
    return globalRateLimiter(c, next);
});

// 6. LLM Documentation Endpoints (llmstxt.org Standard)
app.get("/llms.txt", async (c) => {
    if (c.env && (c.env as any).ASSETS) {
        const assetRes = await (c.env as any).ASSETS.fetch(new Request(new URL("/llms.txt", c.req.url)));
        if (assetRes.ok) return assetRes;
    }
    c.header("Content-Type", "text/plain; charset=utf-8");
    c.header(
        "Cache-Control",
        "public, max-age=3600, stale-while-revalidate=86400",
    );
    return c.text(getLlmsTxt());
});

app.get("/llms-full.txt", async (c) => {
    if (c.env && (c.env as any).ASSETS) {
        const assetRes = await (c.env as any).ASSETS.fetch(new Request(new URL("/llms-full.txt", c.req.url)));
        if (assetRes.ok) return assetRes;
    }
    c.header("Content-Type", "text/plain; charset=utf-8");
    c.header(
        "Cache-Control",
        "public, max-age=3600, stale-while-revalidate=86400",
    );
    return c.text(getLlmsFullTxt());
});

// 6b. Postman Collection Endpoints (Auto-discoverable / Direct Download)
app.get("/opengeo-cambodia.postman_collection.json", async (c) => {
    if (c.env && (c.env as any).ASSETS) {
        const assetRes = await (c.env as any).ASSETS.fetch(new Request(new URL("/opengeo-cambodia.postman_collection.json", c.req.url)));
        if (assetRes.ok) return assetRes;
    }
    const publicPath = path.join(publicDir, "opengeo-cambodia.postman_collection.json");
    if (fs.existsSync(publicPath)) {
        c.header("Content-Type", "application/json; charset=utf-8");
        c.header("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
        return c.body(fs.readFileSync(publicPath, "utf-8"));
    }
    return c.notFound();
});

app.get("/postman", (c) => {
    return c.redirect("/opengeo-cambodia.postman_collection.json", 302);
});

// 7. Static Branding & Logo Endpoints
app.get("/cover.webp", async (c) => {
    if (c.env && (c.env as any).ASSETS) {
        const assetRes = await (c.env as any).ASSETS.fetch(new Request(new URL("/cover.webp", c.req.url)));
        if (assetRes.ok) return assetRes;
    }
    const filePath = path.join(publicDir, "cover.webp");
    if (fs.existsSync(filePath)) {
        c.header("Content-Type", "image/webp");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath));
    }
    return c.notFound();
});

app.get("/logo.jpg", (c) => {
    const filePath = path.join(publicDir, "logo.jpg");
    if (fs.existsSync(filePath)) {
        c.header("Content-Type", "image/jpeg");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath));
    }
    return c.notFound();
});

app.get("/logo.jpeg", (c) => {
    return c.redirect("/logo.jpg", 301);
});

app.get("/logo.png", (c) => {
    const filePath = path.join(publicDir, "logo.png");
    if (fs.existsSync(filePath)) {
        c.header("Content-Type", "image/png");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath));
    }
    const fallbackPath = path.join(
        publicDir,
        "logo",
        "icon-512.png",
    );
    if (fs.existsSync(fallbackPath)) {
        c.header("Content-Type", "image/png");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(fallbackPath));
    }
    return c.notFound();
});

app.get("/logo.svg", (c) => {
    const filePath = path.join(publicDir, "logo.svg");
    if (fs.existsSync(filePath)) {
        c.header("Content-Type", "image/svg+xml");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath, "utf-8"));
    }
    return c.redirect("/logo.jpg", 302);
});

app.get("/logo-icon.svg", (c) => {
    const filePath = path.join(publicDir, "logo-icon.svg");
    if (fs.existsSync(filePath)) {
        c.header("Content-Type", "image/svg+xml");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath, "utf-8"));
    }
    return c.redirect("/logo.svg", 302);
});

app.get("/site.webmanifest", (c) => {
    const filePath = path.join(publicDir, "site.webmanifest");
    if (fs.existsSync(filePath)) {
        c.header("Content-Type", "application/manifest+json");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath, "utf-8"));
    }
    return c.notFound();
});

app.get("/robots.txt", async (c) => {
    if (c.env && (c.env as any).ASSETS) {
        const assetRes = await (c.env as any).ASSETS.fetch(new Request(new URL("/robots.txt", c.req.url)));
        if (assetRes.ok) return assetRes;
    }
    const filePath = path.join(publicDir, "robots.txt");
    if (fs.existsSync(filePath)) {
        c.header("Content-Type", "text/plain; charset=utf-8");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath, "utf-8"));
    }
    return c.text(
        "User-agent: *\nAllow: /\nAllow: /api/geocode/reverse?lat=11.5564&lon=104.9282\nAllow: /api/geocode/reverse?lon=104.9282&lat=11.5564\nDisallow: /api/geocode/reverse?*\n\nUser-agent: Googlebot\nAllow: /\nAllow: /api/geocode/reverse?lat=11.5564&lon=104.9282\nAllow: /api/geocode/reverse?lon=104.9282&lat=11.5564\nDisallow: /api/geocode/reverse?*\n\nSitemap: https://opengeo-cambodia.pphat.me/sitemap.xml\n",
    );
});

app.get("/sitemap.xml", async (c) => {
    if (c.env && (c.env as any).ASSETS) {
        const assetRes = await (c.env as any).ASSETS.fetch(new Request(new URL("/sitemap.xml", c.req.url)));
        if (assetRes.ok) return assetRes;
    }
    const filePath = path.join(publicDir, "sitemap.xml");
    if (fs.existsSync(filePath)) {
        c.header("Content-Type", "application/xml; charset=utf-8");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath, "utf-8"));
    }
    return c.notFound();
});


app.get("/favicon.ico", (c) => {
    const target = path.join(publicDir, "favicon.ico");
    if (fs.existsSync(target)) {
        c.header("Content-Type", "image/x-icon");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(target));
    }
    return c.redirect("/logo.jpg", 302);
});

app.get("/logo/*", (c) => {
    const relativeSubPath = c.req.path.replace(/^\/logo\//, "");
    const safePath = path.normalize(relativeSubPath).replace(
        /^(\.\.[\/\\])+/,
        "",
    );
    const filePath = path.join(publicDir, "logo", safePath);

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const mimeTypes: Record<string, string> = {
            ".png": "image/png",
            ".ico": "image/x-icon",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".svg": "image/svg+xml",
            ".webp": "image/webp",
            ".json": "application/json",
            ".webmanifest": "application/manifest+json",
        };
        c.header("Content-Type", mimeTypes[ext] || "application/octet-stream");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath));
    }
    return c.notFound();
});

// Per-page social share covers (public/cover/*.webp). On Cloudflare these are served as static assets;
// this route serves them from disk in Node. Only plain `name.webp` files are allowed (no traversal).
app.get("/cover/:file", async (c) => {
    const file = c.req.param("file");
    if (!/^[a-z0-9-]+\.webp$/i.test(file)) return c.notFound();
    if (c.env && (c.env as any).ASSETS) {
        const assetRes = await (c.env as any).ASSETS.fetch(new Request(new URL(`/cover/${file}`, c.req.url)));
        if (assetRes.ok) return assetRes;
    }
    const filePath = path.join(publicDir, "cover", file);
    if (typeof fs?.existsSync === "function" && fs.existsSync(filePath)) {
        c.header("Content-Type", "image/webp");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath));
    }
    return c.notFound();
});

// Bulk data downloads (public/data). On Cloudflare these are served directly as static assets.
app.get("/data/*", (c) => {
    const relativeSubPath = c.req.path.replace(/^\/data\//, "");
    const safePath = path.normalize(relativeSubPath).replace(/^(\.\.[\/\\])+/, "");
    const dataDir = path.join(publicDir, "data");
    const filePath = path.join(dataDir, safePath);
    if (!filePath.startsWith(dataDir + path.sep)) return c.notFound();

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const mimeTypes: Record<string, string> = {
            ".csv": "text/csv; charset=utf-8",
            ".json": "application/json; charset=utf-8",
        };
        c.header("Content-Type", mimeTypes[ext] || "application/octet-stream");
        c.header("Cache-Control", "public, max-age=86400");
        return c.body(fs.readFileSync(filePath));
    }
    return c.notFound();
});

// Hashed JS/CSS bundles of the React app (Node only; Cloudflare serves these as static assets)
app.get("/assets/*", (c) => {
    if (!clientDir) return c.notFound();
    const assetsDir = path.join(clientDir, "assets");
    const filePath = path.join(assetsDir, path.normalize(c.req.path.replace(/^\/assets\//, "")));
    if (!filePath.startsWith(assetsDir + path.sep) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        return c.notFound();
    }
    const types: Record<string, string> = {
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".woff2": "font/woff2",
    };
    c.header("Content-Type", types[path.extname(filePath).toLowerCase()] || "application/octet-stream");
    c.header("Cache-Control", "public, max-age=31536000, immutable");
    return c.body(fs.readFileSync(filePath));
});

// 8. Web app pages (React SPA: landing/explorer, API docs, and boundaries map)
app.get("/docs", (c) => serveSpa(c));
app.get("/docs/*", (c) => serveSpa(c));
// The Playground was removed: send old links (and search results) to the docs, which have live examples
const playgroundRedirect = (c: Context) => c.redirect(c.req.query("lang") === "km" ? "/docs?lang=km" : "/docs", 301);
app.get("/playground", playgroundRedirect);
app.get("/playground/*", playgroundRedirect);
app.get("/map", (c) => serveSpa(c));
app.get("/demo", (c) => {
    const lang = c.req.query("lang");
    return c.redirect(lang === "km" ? "/?lang=km" : "/", 301);
});

const SEO_CRAWLER_UA =
    /googlebot|google-inspectiontool|bingbot|duckduckbot|yandex|baiduspider|applebot|slurp|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp|pinterest|embedly|redditbot|gptbot|oai-searchbot|claudebot|claude-searchbot|perplexitybot|amazonbot|ccbot|petalbot/i;

// 8. API Root Welcome Endpoint (Auto-detects Browser vs API client)
app.get("/", (c) => {
    const accept = c.req.header("Accept") || "";
    // Same URL serves HTML or JSON — keep browser/CDN caches from mixing them up
    c.header("Vary", "Accept, User-Agent");
    // Search and link-preview crawlers often send `Accept: */*`; give them the HTML page, not the JSON index
    const isCrawler = SEO_CRAWLER_UA.test(c.req.header("User-Agent") || "");
    if ((accept.includes("text/html") || isCrawler) && !c.req.query("json")) {
        return serveSpa(c);
    }

    c.header(
        "Cache-Control",
        "public, max-age=3600, stale-while-revalidate=86400",
    );
    return c.json({
        name: "OpenGeo Cambodia API",
        purpose: "Open API for Cambodia geography data",
        pillars: [
            "1. Administrative Hierarchy (Provinces, Districts, Communes, Villages)",
            "2. Allow user to use for free (100% Free & Open Access, No API Keys, No Paywalls)",
            "3. Provide fast response time (Sub-1ms in-memory cascading lookups)",
        ],
        description:
            "An Open API for Cambodia geography data providing complete 4-tier administrative hierarchy (25 Provinces, 210 Districts, 1,661 Communes, and 14,576 Villages), 100% free to use, with sub-1ms response times",
        dataSource: "https://data.mef.gov.kh/",
        version: APP_VERSION,
        documentation: "/api/info",
        llms: "/llms.txt",
        llmsFull: "/llms-full.txt",
        postman: "/opengeo-cambodia.postman_collection.json",
        demo: "/demo",
        health: "/health",
        endpoints: {
            provinces: "/api/admin/provinces",
            search: "/api/admin/search?q=:query",
            reverse: "/api/geocode/reverse?lat=:lat&lon=:lon",
            stats: "/api/admin/stats",
            boundaries: "/api/boundaries?level=:level",
            boundaryProvinces: "/api/boundaries/provinces",
            boundaryDistricts: "/api/boundaries/districts?province_code=:code",
            boundaryCommunes: "/api/boundaries/communes?district_code=:code",
            boundaryItem: "/api/boundaries/item/:code",
            chat: "/api/chat",
            chatStatus: "/api/chat/status",
        },
    });
});

// 8. Mount API Routes
app.route("/api/admin", adminRoutes);
app.route("/api/boundaries", boundariesRoutes);
app.route("/api/geocode", geocodeRoutes);
app.route("/api/chat", chatRoutes);
app.route("/", healthRoutes);

// 8. 404 Not Found Handler
app.notFound((c) => {
    const accept = c.req.header("Accept") || "";
    if (accept.includes("text/html") && !c.req.path.startsWith("/api/")) {
        c.header("X-Robots-Tag", "noindex, nofollow");
        return serveSpa(c, 404);
    }
    return c.json(
        {
            success: false,
            error: "Endpoint not found",
            path: c.req.path,
            documentation: "/api/info",
        },
        404,
    );
});

// 9. Global Error Handler with Production Sanitization (CWE-209 Prevention)
app.onError((err, c) => {
    console.error("[Hono Error]", err);
    const isProd = config.nodeEnv === "production";
    const errorMessage = isProd
        ? "Internal Server Error"
        : err.message || "Internal Server Error";

    return c.json(
        {
            success: false,
            error: errorMessage,
        },
        500,
    );
});

export default app;
