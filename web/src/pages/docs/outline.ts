import { useEffect, useMemo, useState } from "react";
import { useI18n, type MessageKey } from "../../i18n";
import { ENDPOINTS, GROUPS, type EndpointGroup } from "./endpoints";

/**
 * The docs page as a handbook: parts made of numbered chapters, in page order.
 * Chapter ids are the section ids already on the page, so existing #anchors keep working.
 */
type ChapterDef = { id: string; key?: MessageKey; group?: EndpointGroup; source: string };

const PART_DEFS: { id: string; numeral: string; title: MessageKey; chapters: ChapterDef[] }[] = [
    {
        id: "guide",
        numeral: "I",
        title: "docs.groupGuide",
        chapters: [
            { id: "introduction", key: "docs.navIntro", source: "01-introduction.md" },
            { id: "quickstart", key: "docs.navQuickstart", source: "02-quickstart.md" },
            { id: "concepts", key: "docs.navConcepts", source: "03-concepts.md" },
            { id: "responses", key: "docs.navResponses", source: "04-responses.md" },
            { id: "rate-limits", key: "docs.navLimits", source: "05-rate-limits.md" },
            { id: "best-practices", key: "docs.navBestPractices", source: "12-best-practices.md" },
        ],
    },
    {
        id: "api",
        numeral: "II",
        title: "docs.partApi",
        chapters: GROUPS.map((g) => ({ id: g.id, group: g.id, source: `api-${g.id === "geocode" ? "geocoding" : g.id}.md` })),
    },
    {
        id: "reference",
        numeral: "III",
        title: "docs.groupReference",
        chapters: [
            { id: "model-admin", key: "docs.navAdminItem", source: "06-model-admin.md" },
            { id: "model-boundary", key: "docs.navBoundary", source: "07-model-boundary.md" },
            { id: "model-geocode", key: "docs.navGeocode", source: "08-model-geocode.md" },
            { id: "downloads", key: "docs.navDownloads", source: "09-downloads.md" },
            { id: "llms", key: "docs.navLlms", source: "10-llms.md" },
            { id: "source", key: "docs.navSource", source: "11-source.md" },
        ],
    },
];

export interface Chapter {
    id: string;
    /** 1-based, continuous across parts */
    number: number;
    /** "01", "02", … */
    label: string;
    title: string;
    part: Part;
    group?: EndpointGroup;
    /** Markdown file under web/src/pages/docs/content, for the "edit this chapter" link */
    source: string;
    /** Endpoint anchors inside an API chapter */
    endpoints: { id: string; title: string; path: string; filter: string }[];
}

export interface Part {
    id: string;
    numeral: string;
    title: string;
    chapters: Chapter[];
}

export function useHandbook() {
    const { t, tx } = useI18n();
    return useMemo(() => {
        let n = 0;
        const parts: Part[] = PART_DEFS.map((p) => {
            const part: Part = { id: p.id, numeral: p.numeral, title: t(p.title), chapters: [] };
            part.chapters = p.chapters.map((c) => {
                n += 1;
                const group = c.group ? GROUPS.find((g) => g.id === c.group) : undefined;
                return {
                    id: c.id,
                    number: n,
                    label: String(n).padStart(2, "0"),
                    title: group ? tx(group.title) : t(c.key!),
                    part,
                    group: c.group,
                    source: c.source,
                    endpoints: c.group
                        ? ENDPOINTS.filter((e) => e.group === c.group).map((e) => ({
                              id: `ep-${e.id}`,
                              title: tx(e.title),
                              path: e.path,
                              filter: `${e.path} ${e.title.en} ${e.title.km}`.toLowerCase(),
                          }))
                        : [],
                };
            });
            return part;
        });
        const chapters = parts.flatMap((p) => p.chapters);
        return { parts, chapters };
    }, [t, tx]);
}

/** Every scroll-spy target in document order: each chapter, then its endpoints. */
export function spyIds(chapters: Chapter[]): string[] {
    return chapters.flatMap((c) => [c.id, ...c.endpoints.map((e) => e.id)]);
}

/** Which chapter an anchor id (chapter or endpoint) belongs to. */
export function chapterOf(chapters: Chapter[], id: string): Chapter {
    return chapters.find((c) => c.id === id || c.endpoints.some((e) => e.id === id)) ?? chapters[0];
}

/**
 * Scroll spy: the last target whose top has passed the reading line under the nav.
 * Position-based rather than "first visible", because a chapter section contains its endpoint cards.
 */
export function useScrollSpy(ids: string[]): string {
    const [active, setActive] = useState(ids[0] ?? "");
    const key = ids.join("|");
    useEffect(() => {
        const els = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
        let frame = 0;
        const update = () => {
            frame = 0;
            // Anchor jumps land 132–168px down (scroll-padding + scroll-margin), so the line sits just below that
            const line = Math.min(200, window.innerHeight * 0.35);
            let current = els[0];
            for (const el of els) {
                if (el.getBoundingClientRect().top - line <= 0) current = el;
                else break;
            }
            // At the very bottom, the last short chapters can never reach the line
            if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
                current = els[els.length - 1];
            }
            if (current) setActive(current.id);
        };
        const onScroll = () => {
            if (!frame) frame = requestAnimationFrame(update);
        };
        update();
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll);
        return () => {
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onScroll);
            if (frame) cancelAnimationFrame(frame);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    return active;
}
