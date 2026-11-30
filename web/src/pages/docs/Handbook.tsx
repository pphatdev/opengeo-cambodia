import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../../components/Icon";
import { REPO_URL } from "../../components/Nav";
import { cx } from "../../components/ui";
import { useI18n } from "../../i18n";
import { APP_VERSION } from "../../lib/version";
import type { Chapter, Part } from "./outline";

const eyebrow = "font-mono text-[11px] font-semibold uppercase tracking-[.16em] km:font-khmer km:text-[12.5px] km:normal-case km:tracking-normal";

/** Thin accent bar under the nav showing how far through the handbook the reader is. */
export function ReadingProgress() {
    const bar = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        let frame = 0;
        const update = () => {
            frame = 0;
            const max = document.documentElement.scrollHeight - window.innerHeight;
            const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
            if (bar.current) bar.current.style.transform = `scaleX(${p})`;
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
    }, []);
    return (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-80 h-0.5" aria-hidden="true">
            <div ref={bar} className="h-full origin-left scale-x-0 bg-accent" />
        </div>
    );
}

/** Title page: handbook name, edition, and (below lg, where the sidebar is a drawer) the table of contents. */
export function HandbookMasthead({ parts, total }: { parts: Part[]; total: number }) {
    const { t } = useI18n();
    return (
        <header className="mb-12 border-b border-line pb-8">
            <div className={cx(eyebrow, "flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ink-3")}>
                <span className="inline-flex items-center gap-1.5 text-accent">
                    <Icon name="book" className="size-3.5" />
                    {t("docs.handbook")}
                </span>
                <span aria-hidden="true">·</span>
                <span>{t("docs.edition")} <span className="normal-case">v{APP_VERSION}</span></span>
                <span aria-hidden="true">·</span>
                <span>{t("docs.chapterCount", { n: total, p: parts.length })}</span>
            </div>
            <p className="mb-1.5 mt-3 font-display text-[22px] font-bold leading-tight tracking-tight text-ink km:font-khmer km:font-semibold">
                {t("docs.handbookTitle")}
            </p>
            <p className="m-0 max-w-[62ch] text-[15px] text-ink-2">{t("docs.handbookLede")}</p>

            <nav aria-label={t("docs.contents")} className="mt-7 lg:hidden">
                <div className={cx(eyebrow, "mb-3 text-ink-3")}>{t("docs.contents")}</div>
                <div className="grid gap-5 sm:grid-cols-2">
                    {parts.map((p) => (
                        <div key={p.id}>
                            <div className="mb-1.5 flex items-baseline gap-2 border-b border-line pb-1.5 text-[13px] font-semibold text-ink km:font-khmer">
                                <span className="font-mono text-[11px] text-accent">{p.numeral}</span>
                                {p.title}
                            </div>
                            <ol className="m-0 list-none p-0">
                                {p.chapters.map((c) => (
                                    <li key={c.id}>
                                        <a href={`#${c.id}`} className="flex gap-3 py-1 text-[14px] text-ink-2 no-underline hover:text-accent km:font-khmer">
                                            <span className="w-5 flex-none font-mono text-[12px] leading-[1.9] text-ink-3">{c.label}</span>
                                            <span className="min-w-0">{c.title}</span>
                                        </a>
                                    </li>
                                ))}
                            </ol>
                        </div>
                    ))}
                </div>
            </nav>
        </header>
    );
}

/** One chapter: running head ("Chapter 03 · Guide"), the section content, and the previous/next pager. */
export function ChapterFrame({ chapter, prev, next, children }: { chapter: Chapter; prev?: Chapter; next?: Chapter; children: ReactNode }) {
    const { t } = useI18n();
    return (
        <article
            aria-label={`${t("docs.chapter", { n: chapter.label })}: ${chapter.title}`}
            className={cx(
                "mb-16 last:mb-6",
                // The running head sits above the section, so anchor jumps land above it
                "[&_section]:scroll-mt-12",
                // The chapter's opening heading follows the running head directly
                "[&_.markdown-body:first-child>h2:first-child]:mt-3",
                // Book-like measure for running text; tables, code and cards keep the full width
                "[&_.markdown-body>p]:max-w-[72ch] [&_.markdown-body>ul]:max-w-[72ch] [&_.markdown-body>ol]:max-w-[72ch]",
            )}
        >
            <div className={cx(eyebrow, "flex items-center gap-3 text-ink-3")}>
                <span className="h-px w-6 bg-accent" aria-hidden="true" />
                <span className="text-accent">{t("docs.chapter", { n: chapter.label })}</span>
                <span aria-hidden="true">·</span>
                <span>{chapter.part.title}</span>
            </div>
            {children}
            <ChapterPager prev={prev} next={next} />
        </article>
    );
}

function ChapterPager({ prev, next }: { prev?: Chapter; next?: Chapter }) {
    const { t } = useI18n();
    const card = "group flex min-w-0 flex-col gap-0.5 rounded-xl border border-line bg-surface px-4 py-3 no-underline transition-colors hover:border-accent/50";
    return (
        <nav aria-label={`${t("docs.prevChapter")} / ${t("docs.nextChapter")}`} className="mt-10 grid gap-3 border-t border-line pt-6 sm:grid-cols-2">
            {prev ? (
                <a href={`#${prev.id}`} className={card}>
                    <span className={cx(eyebrow, "inline-flex items-center gap-1.5 text-ink-3")}>
                        <Icon name="arrow" className="size-3 rotate-180" />
                        {t("docs.prevChapter")}
                    </span>
                    <span className="truncate text-[14.5px] font-medium text-ink group-hover:text-accent km:font-khmer">
                        <span className="mr-2 font-mono text-[12px] text-ink-3">{prev.label}</span>
                        {prev.title}
                    </span>
                </a>
            ) : (
                <span className="max-sm:hidden" />
            )}
            {next && (
                <a href={`#${next.id}`} className={cx(card, "sm:items-end sm:text-right")}>
                    <span className={cx(eyebrow, "inline-flex items-center gap-1.5 text-ink-3")}>
                        {t("docs.nextChapter")}
                        <Icon name="arrow" className="size-3" />
                    </span>
                    <span className="truncate text-[14.5px] font-medium text-ink group-hover:text-accent km:font-khmer">
                        <span className="mr-2 font-mono text-[12px] text-ink-3">{next.label}</span>
                        {next.title}
                    </span>
                </a>
            )}
        </nav>
    );
}

/** Right rail (xl+): the active chapter's sub-headings or endpoints, its position, and an edit link. */
export function ChapterRail({ chapter, total, active }: { chapter: Chapter; total: number; active: string }) {
    const { t, lang } = useI18n();
    const [headings, setHeadings] = useState<{ id: string; text: string }[]>([]);

    // Sub-headings come from the rendered Markdown, so read them from the DOM
    useEffect(() => {
        if (chapter.endpoints.length) {
            setHeadings(chapter.endpoints.map((e) => ({ id: e.id, text: e.title })));
            return;
        }
        const root = document.getElementById(chapter.id);
        const hs = root ? [...root.querySelectorAll<HTMLHeadingElement>("h3[id]")] : [];
        setHeadings(hs.map((h) => ({ id: h.id, text: h.textContent?.trim() ?? "" })));
    }, [chapter, lang]);

    return (
        <aside aria-label={t("docs.inThisChapter")} className="sticky top-16 hidden h-[calc(100vh-64px)] overflow-y-auto py-12 scrollbar-thin xl:block">
            <div className={cx(eyebrow, "mb-1 text-ink-3")}>{t("docs.chapterOf", { n: chapter.number, total })}</div>
            <div className="mb-2 h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(chapter.number / total) * 100}%` }} />
            </div>
            <p className="mb-5 mt-0 text-[14px] font-semibold leading-snug text-ink km:font-khmer">{chapter.title}</p>
            {headings.length > 0 && (
                <>
                    <div className={cx(eyebrow, "mb-2 text-ink-3")}>{t("docs.inThisChapter")}</div>
                    <ul className="m-0 mb-6 list-none border-l border-line p-0">
                        {headings.map((h) => (
                            <li key={h.id}>
                                <a
                                    href={`#${h.id}`}
                                    aria-current={active === h.id ? "location" : undefined}
                                    className={cx(
                                        "-ml-px block border-l py-1 pl-3 text-[13px] leading-snug no-underline transition-colors km:font-khmer",
                                        active === h.id ? "border-accent text-ink" : "border-transparent text-ink-3 hover:text-ink",
                                    )}
                                >
                                    {h.text}
                                </a>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            <a
                href={`${REPO_URL}/edit/master/web/src/pages/docs/content/${chapter.source}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[12.5px] text-ink-3 no-underline hover:text-accent km:font-khmer"
            >
                <Icon name="github" className="size-3.5" />
                {t("docs.editChapter")}
            </a>
        </aside>
    );
}
