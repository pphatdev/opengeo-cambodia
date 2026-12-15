import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { secureHeaders } from "hono/secure-headers";
import { etag } from "hono/etag";

import { config } from "./config.ts";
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
const llmsTxtPath = rootDir ? path.resolve(rootDir, "llms.txt") : "";
const llmsFullTxtPath = rootDir ? path.resolve(rootDir, "llms-full.txt") : "";
const publicDir = (rootDir && typeof fs?.existsSync === "function" && fs.existsSync(path.resolve(rootDir, "public")))
    ? path.resolve(rootDir, "public")
    : (currentDir ? path.resolve(currentDir, "..", "public") : "");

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
        // JSON and data files only: the website (pphatdev/opengeo-cambodia.pphat.me) sets its own policy
        contentSecurityPolicy: {
            defaultSrc: ["'none'"],
            frameAncestors: ["'none'"],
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

// Bulk data downloads (public/data). On Cloudflare these are served directly as static assets.
app.get("/data/*", async (c) => {
    if (c.env && (c.env as any).ASSETS) {
        const assetRes = await (c.env as any).ASSETS.fetch(new Request(new URL(c.req.path, c.req.url)));
        if (assetRes.ok) return assetRes;
    }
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

// 8. API Root Welcome Endpoint
app.get("/", (c) => {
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

// The bare /api path has no data of its own: send it to the endpoint index
app.get("/api", (c) => c.redirect("/api/info", 302));

// 8. Mount API Routes
app.route("/api/admin", adminRoutes);
app.route("/api/boundaries", boundariesRoutes);
app.route("/api/geocode", geocodeRoutes);
app.route("/api/chat", chatRoutes);
app.route("/", healthRoutes);

// 8. 404 Not Found Handler
app.notFound((c) => {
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
