/**
 * =========================================================================
 * OpenGeo Cambodia - XML Sitemap Generator
 * =========================================================================
 *
 * Generates an SEO-optimized, standards-compliant XML sitemap (sitemaps.org)
 * covering Web Pages, Multilingual Alternates, Core API Endpoints,
 * GeoJSON Boundaries, and Open Data CSV downloads.
 *
 * Outputs to:
 * - public/sitemap.xml (source asset)
 * - dist/client/sitemap.xml (Vite client build output)
 * - dist/public/sitemap.xml (Node dist asset)
 *
 * Usage:
 *   deno task generate:sitemap
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..", "..");

const DOMAIN = "https://opengeo-cambodia.pphat.me";

interface SitemapUrl {
    loc: string;
    lastmod?: string;
    changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
    priority?: string;
    alternates?: Array<{ hreflang: string; href: string }>;
}

/** Last commit date (YYYY-MM-DD) of the given paths, or undefined without git or with a shallow clone. */
function gitLastMod(paths: string[]): string | undefined {
    const git = (...args: string[]) => execFileSync("git", args, { cwd: rootDir, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    try {
        if (git("rev-parse", "--is-shallow-repository") !== "false") return undefined;
        return git("log", "-1", "--format=%cs", "--", ...paths) || undefined;
    } catch {
        return undefined;
    }
}

/** The date already in the committed sitemap: the fallback for Docker and CI builds without history. */
function previousLastMod(loc: string): string | undefined {
    const file = path.join(rootDir, "public", "sitemap.xml");
    if (!fs.existsSync(file)) return undefined;
    const entry = fs.readFileSync(file, "utf-8").split("<url>").find((e) => e.includes(`<loc>${escapeXml(loc)}</loc>`));
    return entry?.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
}

/** One entry per language: every hreflang version of a page needs its own <url>. */
function localizedPage(pagePath: string, sources: string[], meta: Pick<SitemapUrl, "changefreq" | "priority">): SitemapUrl[] {
    const en = `${DOMAIN}${pagePath}`;
    const km = `${en}?lang=km`;
    // Real content dates only: search engines ignore lastmod when it changes on every build
    const lastmod = gitLastMod(sources) ?? previousLastMod(en);
    const alternates = [
        { hreflang: "km", href: km },
        { hreflang: "en", href: en },
        { hreflang: "x-default", href: en },
    ];
    return [en, km].map((loc) => ({ loc, lastmod, ...meta, alternates }));
}

// 1. Top-Level Web Pages with Multilingual Support (Khmer & English)
const webPages: SitemapUrl[] = [
    ...localizedPage("/", ["web/src/pages/home", "public/data"], { changefreq: "weekly", priority: "1.0" }),
    ...localizedPage("/docs", ["web/src/pages/docs"], { changefreq: "weekly", priority: "0.9" }),
    ...localizedPage("/map", ["web/src/pages/map", "public/boundaries"], { changefreq: "monthly", priority: "0.8" }),
];

// Combine only user-facing, indexable web pages (Google Search & sitemaps.org guidelines)
// Raw API endpoints, machine specs, and downloads are excluded so they do not trigger
// "Crawled - currently not indexed" warnings in Google Search Console.
const allUrls: SitemapUrl[] = [
    ...webPages,
];

function escapeXml(unsafe: string): string {
    return unsafe.replace(/[<>&'"]/g, (c) => {
        switch (c) {
            case "<": return "&lt;";
            case ">": return "&gt;";
            case "&": return "&amp;";
            case "'": return "&apos;";
            case '"': return "&quot;";
            default: return c;
        }
    });
}

// Generate XML content
function buildXml(urls: SitemapUrl[]): string {
    const lines: string[] = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
        '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ];

    for (const u of urls) {
        lines.push("    <url>");
        lines.push(`        <loc>${escapeXml(u.loc)}</loc>`);
        if (u.alternates) {
            for (const alt of u.alternates) {
                lines.push(`        <xhtml:link rel="alternate" hreflang="${alt.hreflang}" href="${escapeXml(alt.href)}"/>`);
            }
        }
        if (u.lastmod) {
            lines.push(`        <lastmod>${u.lastmod}</lastmod>`);
        }
        if (u.changefreq) {
            lines.push(`        <changefreq>${u.changefreq}</changefreq>`);
        }
        if (u.priority) {
            lines.push(`        <priority>${u.priority}</priority>`);
        }
        lines.push("    </url>");
    }

    lines.push("</urlset>");
    lines.push("");
    return lines.join("\n");
}

export function generateSitemap(): string {
    const xml = buildXml(allUrls);

    // Write targets
    const targets = [
        path.join(rootDir, "public", "sitemap.xml"),
        path.join(rootDir, "dist", "client", "sitemap.xml"),
        path.join(rootDir, "dist", "public", "sitemap.xml"),
    ];

    for (const target of targets) {
        try {
            const dir = path.dirname(target);
            if (fs.existsSync(dir)) {
                fs.writeFileSync(target, xml, "utf-8");
                console.log(`🗺️  Wrote sitemap (${allUrls.length} URLs) -> ${path.relative(rootDir, target)}`);
            }
        } catch (err) {
            console.warn(`⚠️ Failed writing sitemap to ${target}:`, err);
        }
    }

    return xml;
}

// Auto-run if executed as CLI
if (import.meta.main) {
    console.log("🚀 Building XML Sitemap for OpenGeo Cambodia...");
    generateSitemap();
    console.log(`✅ Sitemap generation completed (${allUrls.length} indexable URLs)!`);
}

