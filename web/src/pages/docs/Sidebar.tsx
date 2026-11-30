import { useState } from "react";
import { Link } from "react-router";
import { Icon } from "../../components/Icon";
import { LangSwitch, REPO_URL } from "../../components/Nav";
import { cx, focusRing, iconBtn } from "../../components/ui";
import { useI18n } from "../../i18n";
import { useTheme } from "../../lib/theme";
import type { Chapter, Part } from "./outline";

/** Small badges for endpoints worth calling out */
const ENDPOINT_TAGS: Record<string, string> = {
    "ep-b-zone": "PIP",
};

const partHead = "mb-1.5 mt-0 flex items-baseline gap-2 pl-2.5 font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-3 km:font-khmer km:text-xs km:normal-case km:tracking-normal";
const row = "relative flex items-center gap-2 rounded-[7px] px-2.5 py-1.25 text-[13.5px] leading-[1.4] no-underline transition-colors";

function EndpointRow({ e, active, onNavigate }: { e: Chapter["endpoints"][number]; active: string; onNavigate: () => void }) {
    const isActive = active === e.id;
    return (
        <li className="m-0 p-0">
            <a
                href={`#${e.id}`}
                onClick={onNavigate}
                title={`GET ${e.path}`}
                aria-current={isActive ? "location" : undefined}
                className={cx(
                    row,
                    // An accent tick sits exactly on the chapter's guide line when active
                    "before:absolute before:-left-2.25 before:inset-y-1 before:w-0.5 before:rounded-full before:content-['']",
                    isActive ? "bg-surface font-medium text-ink before:bg-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                )}
            >
                <span className="w-6.5 flex-none font-mono text-[9.5px] font-semibold text-ok">GET</span>
                <span className="min-w-0 truncate text-[13px] km:font-khmer">{e.title}</span>
                {ENDPOINT_TAGS[e.id] && (
                    <span className="ml-auto flex-none rounded bg-surface-2 px-1.5 py-px font-mono text-[10px] text-ink-3">{ENDPOINT_TAGS[e.id]}</span>
                )}
            </a>
        </li>
    );
}

function ChapterRow({ c, active, current, onNavigate }: { c: Chapter; active: string; current: Chapter; onNavigate: () => void }) {
    const isActive = active === c.id;
    const inChapter = current.id === c.id;
    return (
        <a
            href={`#${c.id}`}
            onClick={onNavigate}
            aria-current={isActive ? "location" : undefined}
            className={cx(
                row,
                isActive
                    ? "bg-surface font-medium text-ink shadow-[inset_2px_0_0_var(--og-accent)]"
                    : cx("text-ink-2 hover:bg-surface-2 hover:text-ink", inChapter && "font-medium text-ink"),
            )}
        >
            <span className={cx("w-5 flex-none font-mono text-[11px]", inChapter ? "text-accent" : "text-ink-3")}>{c.label}</span>
            <span className="min-w-0 km:font-khmer">{c.title}</span>
        </a>
    );
}

export function Sidebar({
    parts,
    active,
    current,
    total,
    open,
    onNavigate,
}: {
    parts: Part[];
    active: string;
    current: Chapter;
    total: number;
    open: boolean;
    onNavigate: () => void;
}) {
    const { toggle } = useTheme();
    const { t } = useI18n();
    const [query, setQuery] = useState("");
    const q = query.trim().toLowerCase();

    return (
        <aside
            id="sidebar"
            aria-label={t("docs.navLabel")}
            className={cx(
                // Off-canvas drawer below lg; sticky column from lg up
                "scrollbar-thin fixed bottom-0 left-0 top-16 z-90 w-[min(320px,86vw)] overflow-y-auto border-r border-line bg-bg px-4 py-5 transition-transform",
                "lg:sticky lg:top-16 lg:z-auto lg:h-[calc(100vh-64px)] lg:w-auto lg:translate-x-0 lg:border-r-0 lg:bg-transparent lg:py-7 lg:pl-0 lg:pr-2",
                open ? "translate-x-0 shadow-card" : "translate-x-[-105%]",
            )}
        >
            {/* Handbook spine: title and reading position */}
            <div className="mb-4 rounded-xl border border-line bg-surface px-3 py-2.5">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink km:font-khmer">
                    <Icon name="book" className="size-3.5 text-accent" />
                    {t("docs.handbook")}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                        <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(current.number / total) * 100}%` }} />
                    </div>
                    <span className="flex-none font-mono text-[10.5px] text-ink-3 km:font-khmer">{t("docs.chapterOf", { n: current.number, total })}</span>
                </div>
            </div>

            <div className="relative mb-4.5">
                <Icon name="search" className="absolute left-2.5 top-2.5 size-3.75 text-ink-3" />
                <input
                    type="search"
                    placeholder={t("docs.filter")}
                    aria-label={t("docs.filterLabel")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className={cx("h-9 w-full rounded-[9px] border border-line bg-surface pl-8 pr-2.5 text-[13.5px] text-ink km:font-khmer", focusRing)}
                />
            </div>

            {parts.map((p) => {
                // Filtering shows matching chapters and endpoints as a flat list
                const chapters = q ? p.chapters.filter((c) => c.title.toLowerCase().includes(q)) : p.chapters;
                const endpoints = q ? p.chapters.flatMap((c) => c.endpoints.filter((e) => e.filter.includes(q))) : [];
                if (!chapters.length && !endpoints.length) return null;
                return (
                    <div className="mb-5" key={p.id}>
                        <h6 className={partHead}>
                            <span className="text-accent">{t("docs.part", { n: p.numeral })}</span>
                            <span aria-hidden="true">·</span>
                            <span>{p.title}</span>
                        </h6>
                        <ol className="m-0 list-none p-0">
                            {chapters.map((c) => (
                                <li key={c.id} className="m-0 p-0">
                                    <ChapterRow c={c} active={active} current={current} onNavigate={onNavigate} />
                                    {/* Endpoints unfold under the chapter being read */}
                                    {!q && c.endpoints.length > 0 && current.id === c.id && (
                                        <ul className="relative m-0 mb-1 ml-3.25 list-none border-l border-line p-0 pl-2">
                                            {c.endpoints.map((e) => <EndpointRow key={e.id} e={e} active={active} onNavigate={onNavigate} />)}
                                        </ul>
                                    )}
                                </li>
                            ))}
                        </ol>
                        {endpoints.length > 0 && (
                            <ul className="m-0 mt-1 list-none p-0">
                                {endpoints.map((e) => <EndpointRow key={e.id} e={e} active={active} onNavigate={onNavigate} />)}
                            </ul>
                        )}
                    </div>
                );
            })}

            {/* Quick utilities on mobile drawer */}
            <div className="mt-6 flex items-center justify-between border-t border-line pt-4 lg:hidden">
                <Link to="/docs" onClick={onNavigate} className="text-xs font-semibold text-accent no-underline">
                    Docs
                </Link>
                <div className="flex items-center gap-1.5">
                    <LangSwitch />
                    <a href={REPO_URL} className={iconBtn} aria-label={t("nav.github")} target="_blank" rel="noopener noreferrer">
                        <Icon name="github" />
                    </a>
                    <button className={iconBtn} type="button" aria-label={t("nav.theme")} onClick={toggle}>
                        <Icon name="moon" className="dark:hidden" />
                        <Icon name="sun" className="hidden dark:block" />
                    </button>
                </div>
            </div>
        </aside>
    );
}
