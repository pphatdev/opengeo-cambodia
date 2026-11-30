import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Icon, type IconName } from "../../components/Icon";
import { Parallax, Reveal } from "../../components/Parallax";
import { PostmanRunButton } from "../../components/PostmanRunButton";
import { useScrollSteps, Words } from "../../components/ScrollStory";
import { btn, btnGhost, codeCopy, codePre, codeTab, cx, kicker, lvl, sectionH2, wrap } from "../../components/ui";
import { useI18n, type MessageKey } from "../../i18n";
import { PROD_ORIGIN } from "../../lib/api";
import { highlightCode } from "../../lib/highlight";
import { COUNTRY_D, MAP_HEIGHT, MAP_WIDTH } from "./cambodiaMap";
import { useToast } from "../../lib/toast";

/** Kicker + serif title on the left, a short intro on the right. */
export function SectionHead({ kicker: k, title, intro }: { kicker: string; title: string; intro: string }) {
    return (
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
            <Reveal from="words">
                <div className={kicker}>
                    <span data-word="">{k}</span>
                </div>
                <h2 className={sectionH2}>
                    <Words text={title} start={1} />
                </h2>
            </Reveal>
            <Reveal as="p" delay={120} className="m-0 max-w-[32em] text-sm sm:text-base leading-relaxed text-ink-2">{intro}</Reveal>
        </div>
    );
}

/**
 * Dark-mode section edge: a luminous gradient hairline + soft bloom instead of a flat grey border.
 * Renders nothing visible in light mode.
 */
export function GlowEdge({ position = "top", tone = "accent" }: { position?: "top" | "bottom"; tone?: "accent" | "water" }) {
    const via = tone === "water" ? "via-water/70" : "via-accent/70";
    const bloom = tone === "water" ? "bg-water/25" : "bg-accent/25";
    return (
        <div aria-hidden="true" className={cx("pointer-events-none absolute inset-x-0 z-1 hidden dark:block", position === "top" ? "top-0" : "bottom-0")}>
            <div className={cx("h-px w-full bg-linear-to-r from-transparent to-transparent", via)} />
            <div className={cx("absolute left-1/2 h-10 w-2/3 -translate-x-1/2 rounded-full blur-2xl", bloom, position === "top" ? "-top-5" : "-bottom-5")} />
        </div>
    );
}

/** Level → colour token classes for the dark-mode card glows */
const LEVEL_GLOW: Record<string, { line: string; bloom: string; digitsBg: string }> = {
    province: { line: "via-accent", bloom: "bg-accent", digitsBg: "bg-accent/15 text-accent border-accent/35" },
    district: { line: "via-water", bloom: "bg-water", digitsBg: "bg-water/15 text-water border-water/35" },
    commune: { line: "via-warn", bloom: "bg-warn", digitsBg: "bg-warn/15 text-warn border-warn/35" },
    village: { line: "via-ok", bloom: "bg-ok", digitsBg: "bg-ok/15 text-ok border-ok/35" },
};

/** Level → text + underline colour for the code readout */
const LEVEL_TEXT: Record<string, string> = {
    province: "text-accent border-accent",
    district: "text-water border-water",
    commune: "text-warn border-warn",
    village: "text-ok border-ok",
};

/* Section bands: alternating grounds give the page rhythm. */
const pad = "py-20 sm:py-24";
const section = pad;
/** Dark navy band, whichever theme the page is in (scheme-dark swaps the tokens for everything inside). */
const navyBand = cx("scheme-dark relative overflow-hidden border-y border-line bg-bg dark:border-transparent dark:bg-[#03080b]", pad);
/** Soft wash band. Dark: a vertical midnight-blue wash instead of the (near invisible) diagonal tint. */
const washBand = cx(
    "relative border-y border-line bg-[linear-gradient(135deg,var(--og-water-soft),var(--og-bg)_45%,var(--og-accent-soft))]",
    "dark:border-transparent dark:bg-[linear-gradient(180deg,var(--og-bg),#0a1a20_45%,#08151a_70%,var(--og-bg))]",
    pad,
);

/** Soft cyan & mint light pools for the dark band. */
function Glows() {
    return (
        <>
            <Parallax speed={0.3} className="bg-dot-grid pointer-events-none absolute -inset-y-40 inset-x-0 opacity-40" aria-hidden="true" />
            <Parallax speed={0.5} x={0.03} className="pointer-events-none absolute -left-40 -top-40" aria-hidden="true">
                <div className="size-130 rounded-full bg-water/10 blur-3xl" />
            </Parallax>
            <Parallax speed={-0.25} className="pointer-events-none absolute -bottom-48 -right-32" aria-hidden="true">
                <div className="size-140 rounded-full bg-accent/10 blur-3xl dark:bg-accent/15" />
            </Parallax>
            {/* Dark mode: aurora spotlight from the top edge + vignette so the band reads as its own space */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,color-mix(in_srgb,var(--og-accent)_13%,transparent),transparent_70%)] dark:block" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,.45))] dark:block" />
            <GlowEdge position="top" />
            <GlowEdge position="bottom" tone="water" />
        </>
    );
}

const FEATURES: { icon: IconName; n: 1 | 2 | 3 | 4 | 5 | 6; tag: string }[] = [
    { icon: "layers", n: 1, tag: "4 Tiers · NCDD" },
    { icon: "polygon", n: 2, tag: "GeoJSON · RFC 7946" },
    { icon: "lang", n: 3, tag: "UTF-8 · ខ្មែរ / EN" },
    { icon: "zap", n: 4, tag: "< 1ms · Edge Memory" },
    { icon: "key", n: 5, tag: "Zero Auth · CORS *" },
    { icon: "bot", n: 6, tag: "OpenAPI 3.1 · AI" },
];

const HIER = [
    { level: "province", km: "រាជធានីភ្នំពេញ", en: "Phnom Penh", prefix: "", activeDigits: "12", fullCode: "12", digitsLabel: "2 digits" },
    { level: "district", km: "ខណ្ឌចំការមន", en: "Chamkar Mon", prefix: "12", activeDigits: "01", fullCode: "1201", digitsLabel: "4 digits" },
    { level: "commune", km: "សង្កាត់ទន្លេបាសាក់", en: "Tonle Basak", prefix: "1201", activeDigits: "01", fullCode: "120101", digitsLabel: "6 digits" },
    { level: "village", km: "ភូមិ ១", en: "Phum Muoy", prefix: "120101", activeDigits: "01", fullCode: "12010101", digitsLabel: "8 digits" },
] as const;

/**
 * Scroll story: the village code 12010101 assembles itself as you scroll.
 * Each tier card lights up in turn and adds its two digits to the readout above.
 */
function TierStory() {
    const { t, lang } = useI18n();
    const cards = useRef<(HTMLElement | null)[]>([]);
    const active = useScrollSteps(cards);
    const current = active > 0 ? HIER[active - 1] : null;

    return (
        <>
            {/* Code readout: segments take their level colour as each tier is reached */}
            <div className="mb-8 flex flex-wrap items-end gap-x-8 gap-y-3">
                <div className="flex font-mono text-[clamp(34px,5.2vw,60px)] font-semibold leading-none tracking-[.04em]" aria-label={`NCDD 12010101`}>
                    {HIER.map((h, i) => (
                        <span
                            key={h.level}
                            className={cx(
                                "border-b-[3px] px-1.5 pb-2 transition-[color,border-color,opacity] duration-500",
                                i < active ? LEVEL_TEXT[h.level] : "border-line text-ink-3 opacity-40",
                            )}
                        >
                            {h.activeDigits}
                        </span>
                    ))}
                </div>
                <p className="m-0 min-h-[3.2em] max-w-[30em] pb-2 text-sm leading-relaxed text-ink-2" aria-live="polite">
                    {current ? (
                        <>
                            <span className="font-mono text-ink">{current.fullCode}</span>
                            {" = "}
                            <span className={cx("font-semibold", LEVEL_TEXT[current.level].split(" ")[0])}>{t(`level.${current.level}`)}</span>
                            {" · "}
                            <span className={lang === "km" ? "font-khmer" : undefined}>{lang === "km" ? current.km : current.en}</span>
                        </>
                    ) : (
                        t("data.readoutHint")
                    )}
                </p>
            </div>

            {/* 4-tier NCDD code anatomy cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {HIER.map((h, i) => {
                    const on = i < active;
                    return (
                        <Reveal
                            key={h.level}
                            delay={i * 110}
                            className={cx(
                                "relative rounded-2xl",
                                // Connector to the next card fills once that card is reached
                                "lg:not-last:after:absolute lg:not-last:after:-right-4 lg:not-last:after:top-1/2 lg:not-last:after:h-px lg:not-last:after:w-4 lg:not-last:after:transition-colors lg:not-last:after:duration-500 lg:not-last:after:content-['']",
                                i + 1 < active ? "lg:not-last:after:bg-accent" : "lg:not-last:after:bg-line-2",
                            )}
                        >
                            <div
                                ref={(el) => {
                                    cards.current[i] = el;
                                }}
                                className={cx(
                                    "group/card relative isolate flex h-full flex-col justify-between overflow-hidden rounded-2xl glass-card p-5 transition-[opacity,filter,translate] duration-500 dark:bg-[linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.01))]",
                                    !on && "translate-y-1.5 opacity-45 grayscale",
                                )}
                            >
                                {/* Dark mode: level-coloured top rim + bloom that intensifies on hover */}
                                <span aria-hidden="true" className={cx("absolute inset-x-4 top-0 -z-1 hidden h-px bg-linear-to-r from-transparent to-transparent dark:block", LEVEL_GLOW[h.level].line)} />
                                <span aria-hidden="true" className={cx("absolute -top-10 left-1/2 -z-1 hidden size-28 -translate-x-1/2 rounded-full opacity-25 blur-2xl transition-opacity duration-300 group-hover/card:opacity-50 dark:block", LEVEL_GLOW[h.level].bloom)} />

                                <div>
                                    <div className="mb-3.5 flex items-center justify-between gap-2">
                                        <span className={lvl(h.level)}>{t(`level.${h.level}`)}</span>
                                        <span className="font-mono text-[10.5px] text-ink-3">{h.digitsLabel}</span>
                                    </div>
                                    <span className="block font-khmer text-[18px] font-semibold leading-snug text-ink">{h.km}</span>
                                    <span className="text-[13.5px] text-ink-2">{h.en}</span>
                                </div>

                                <div className="mt-4 border-t border-line/60 pt-3.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono text-[11.5px] text-ink-3">{t("data.code")}</span>
                                        <span className="inline-flex items-center font-mono text-[13px] tracking-wider">
                                            {h.prefix && <span className="text-ink-3">{h.prefix}</span>}
                                            <b className={cx("ml-0.5 rounded border px-1.25 py-0.5 font-semibold transition-colors duration-500", on ? LEVEL_GLOW[h.level].digitsBg : "border-line bg-surface-2/40 text-ink-3")}>
                                                {h.activeDigits}
                                            </b>
                                        </span>
                                    </div>
                                    <a
                                        href={`/api/admin/item/${h.fullCode}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="mt-2.5 flex items-center justify-between rounded-lg border border-line/60 bg-surface/40 px-2.5 py-1.5 font-mono text-[11px] text-ink-2 no-underline transition-colors hover:border-accent/50 hover:text-accent"
                                    >
                                        <span className="truncate">GET /api/admin/item/{h.fullCode}</span>
                                        <Icon name="ext" className="size-3 flex-none opacity-70" />
                                    </a>
                                </div>
                            </div>
                        </Reveal>
                    );
                })}
            </div>
        </>
    );
}

export function DataModel() {
    const { t, rt } = useI18n();
    return (
        <section className={navyBand} id="data">
            <Glows />
            <div className={cx(wrap, "relative")}>
                <SectionHead kicker={t("data.kicker")} title={t("data.title")} intro={t("data.intro")} />

                <TierStory />

                {/* Feature spec sheet: one panel, hairline-divided cells, so the tier cards above stay the focus */}
                <Reveal delay={120} className="mt-12 overflow-hidden rounded-2xl border border-line">
                    <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 lg:grid-cols-3">
                        {FEATURES.map((f, i) => (
                            <Reveal key={f.n} delay={160 + i * 65} className="group/feat flex flex-col bg-surface p-6 transition-colors duration-300 hover:bg-surface-2">
                                <div className="mb-4 flex items-center gap-3">
                                    <span className="grid size-9 flex-none place-items-center rounded-lg bg-accent-soft text-accent shadow-[0_0_0_1px_color-mix(in_srgb,var(--og-accent)_30%,transparent)] transition-shadow duration-300 group-hover/feat:shadow-[0_0_0_1px_color-mix(in_srgb,var(--og-accent)_55%,transparent),0_0_24px_-6px_var(--og-accent)] [&_svg]:size-4.5">
                                        <Icon name={f.icon} />
                                    </span>
                                    <h3 className="m-0 text-[16px] font-semibold tracking-[-.01em] text-ink km:font-khmer">
                                        {t(`data.f${f.n}Title` as MessageKey)}
                                    </h3>
                                </div>
                                <p className="rich m-0 flex-1 text-sm leading-relaxed text-ink-2">{rt(`data.f${f.n}Body` as MessageKey)}</p>
                                <span className="mt-4 font-mono text-[10.5px] uppercase tracking-[.08em] text-ink-3">{f.tag}</span>
                            </Reveal>
                        ))}
                    </div>
                </Reveal>
            </div>
        </section>
    );
}

const CODE_SNIPPETS = [
    {
        id: "cascade",
        filename: "address-form.js",
        endpoint: "GET /api/admin/provinces/:id/districts",
        code: `const API = "${PROD_ORIGIN}/api/admin";

async function load(path) {
  const { data } = await fetch(API + path).then(r => r.json());
  return data; // [{ id, code, name_en, name_km, ... }]
}

const provinces = await load("/provinces");

provinceSelect.onchange = async (e) => {
  const districts = await load(\`/provinces/\${e.target.value}/districts\`);
  fill(districtSelect, districts);
};

districtSelect.onchange = async (e) => {
  fill(communeSelect, await load(\`/districts/\${e.target.value}/communes\`));
};

function fill(select, items) {
  select.replaceChildren(...items.map(i =>
    new Option(\`\${i.name_en} · \${i.name_km}\`, i.id)));
}`,
    },
    {
        id: "reverse",
        filename: "reverse-geocode.js",
        endpoint: "GET /api/boundaries/reverse",
        code: `const ORIGIN = "${PROD_ORIGIN}";

// Resolve GPS coordinates (Phnom Penh) to admin units + polygon
const res = await fetch(
  \`\${ORIGIN}/api/boundaries/reverse?lat=11.5564&lon=104.9282\`
);
const { data } = await res.json();

console.log(data.province.name_en, data.province.name_km);
// -> "Phnom Penh" "រាជធានីភ្នំពេញ"

console.log(data.commune.code, data.commune.name_en);
// -> "120101" "Tonle Basak"

// Fetch the GeoJSON boundary polygon for that commune
const geo = await fetch(
  \`\${ORIGIN}/api/boundaries/item/\${data.commune.code}\`
).then(r => r.json());`,
    },
    {
        id: "curl",
        filename: "quickstart.sh",
        endpoint: "REST / cURL",
        code: `# 1. List all 25 provinces & capital
curl "${PROD_ORIGIN}/api/admin/provinces"

# 2. Bilingual search across all 16,472 units
curl "${PROD_ORIGIN}/api/admin/search?q=Siem+Reap&limit=5"

# 3. Full ancestor hierarchy for an 8-digit village code
curl "${PROD_ORIGIN}/api/admin/hierarchy/12010101"

# 4. GeoJSON polygon for a province, district, or commune
curl "${PROD_ORIGIN}/api/boundaries/item/1201"`,
    },
] as const;

export function Quickstart() {
    const { copy } = useToast();
    const { t, rt } = useI18n();
    const [tabIdx, setTabIdx] = useState(0);
    const activeSnippet = CODE_SNIPPETS[tabIdx];

    return (
        <section className={cx(section, "relative overflow-hidden")} id="quickstart">
            <Parallax speed={0.35} className="pointer-events-none absolute -left-24 top-1/3" aria-hidden="true">
                <div className="size-96 rounded-full bg-water/10 blur-[90px] dark:bg-water/15" />
            </Parallax>
            {/* Dark mode: faint blueprint grid fading out from behind the code panel */}
            <Parallax
                speed={0.15}
                className="pointer-events-none absolute -inset-y-24 inset-x-0 hidden bg-[linear-gradient(var(--og-line)_1px,transparent_1px),linear-gradient(90deg,var(--og-line)_1px,transparent_1px)] bg-size-[56px_56px] mask-[radial-gradient(ellipse_55%_60%_at_72%_50%,#000_10%,transparent_75%)] dark:block"
                aria-hidden="true"
            />
            <div className={cx(wrap, "relative grid grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-[1fr_1.18fr]")}>
                <Reveal from="words" className="min-w-0">
                    <div className={kicker}>
                        <span data-word="">{t("quick.kicker")}</span>
                    </div>
                    <h2 className={sectionH2}>
                        <Words text={t("quick.title")} start={1} />
                    </h2>
                    <ol className="mt-7 grid list-none gap-5 p-0">
                        {([1, 2, 3] as const).map((n) => (
                            <li
                                key={n}
                                className="relative grid grid-cols-[36px_1fr] gap-4 not-last:before:absolute not-last:before:-bottom-5 not-last:before:left-[17.5px] not-last:before:top-9 not-last:before:w-px not-last:before:bg-line-2"
                            >
                                <span className="relative z-1 grid size-9 place-items-center rounded-full border border-line-2 bg-surface font-mono text-[13px] font-semibold text-ink-2 shadow-2xs dark:border-accent/40 dark:bg-accent-soft dark:text-accent dark:shadow-[0_0_18px_-4px_var(--og-accent)]">
                                    {n}
                                </span>
                                <div>
                                    <h4 className="mb-1 mt-1 text-[15.5px] font-semibold text-ink">{t(`quick.s${n}Title`)}</h4>
                                    <p className="rich m-0 text-sm leading-relaxed text-ink-2">{rt(`quick.s${n}Body`)}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                    <div className="mt-8 flex flex-wrap gap-3">
                        <Link className={btnGhost} to="/docs#quickstart">
                            {t("quick.full")} <Icon name="arrow" />
                        </Link>
                    </div>
                </Reveal>

                {/* Multi-tab code workbench floats slightly ahead of the page on desktop */}
                <Parallax speed={-0.06} minWidth={1024} className="relative min-w-0">
                    {/* Dark mode: brand bloom behind the panel */}
                    <div aria-hidden="true" className="pointer-events-none absolute -inset-6 hidden rounded-4xl bg-[radial-gradient(ellipse_at_30%_0%,color-mix(in_srgb,var(--og-accent)_22%,transparent),transparent_60%),radial-gradient(ellipse_at_100%_100%,color-mix(in_srgb,var(--og-water)_18%,transparent),transparent_60%)] blur-xl dark:block" />
                    <Reveal
                        from="right"
                        delay={120}
                        className="relative min-w-0 overflow-hidden rounded-2xl border border-code-line/80 bg-code/95 text-code-ink shadow-[0_24px_50px_-16px_rgba(0,0,0,.5),inset_0_1px_1px_0_rgba(255,255,255,.08)] backdrop-blur-md dark:border-transparent dark:[background:linear-gradient(var(--og-code-bg),var(--og-code-bg))_padding-box,linear-gradient(135deg,color-mix(in_srgb,var(--og-accent)_70%,transparent),rgba(255,255,255,.06)_40%,color-mix(in_srgb,var(--og-water)_60%,transparent))_border-box] dark:shadow-[0_30px_70px_-20px_rgba(0,0,0,.9)]"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-code-line px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Quickstart code examples">
                                <div className="mr-1.5 flex items-center gap-1.5 max-sm:hidden" aria-hidden="true">
                                    <span className="size-2.5 rounded-full bg-rose-500/75" />
                                    <span className="size-2.5 rounded-full bg-amber-400/75" />
                                    <span className="size-2.5 rounded-full bg-emerald-400/75" />
                                </div>
                                {CODE_SNIPPETS.map((s, idx) => (
                                    <button
                                        key={s.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={idx === tabIdx}
                                        onClick={() => setTabIdx(idx)}
                                        className={codeTab}
                                    >
                                        {s.filename}
                                    </button>
                                ))}
                            </div>
                            <button className={codeCopy} type="button" onClick={() => copy(activeSnippet.code)}>
                                <Icon name="copy" />
                                {t("common.copy")}
                            </button>
                        </div>
                        <pre className={cx(codePre, "px-4.5 py-4")}>{highlightCode(activeSnippet.code)}</pre>
                        <div className="flex items-center justify-between border-t border-code-line/70 bg-white/2 px-4 py-2 font-mono text-[11px] text-code-dim">
                            <span>{activeSnippet.endpoint}</span>
                            <span className="text-emerald-400">200 OK · application/json</span>
                        </div>
                    </Reveal>
                </Parallax>
            </div>
        </section>
    );
}

const EXT_STYLES = {
    geo: "bg-water-soft text-water border border-water/20 dark:shadow-[0_0_20px_-6px_var(--og-water)]",
    csv: "bg-ok/15 text-ok border border-ok/20 dark:shadow-[0_0_20px_-6px_var(--og-ok)]",
    json: "bg-accent-soft text-accent border border-accent/20 dark:shadow-[0_0_20px_-6px_var(--og-accent)]",
} as const;

/** Dark mode: panel hover rim + glow tinted by file type */
const EXT_HOVER = {
    geo: "dark:hover:border-water/45 dark:hover:shadow-[0_18px_40px_-14px_rgba(0,0,0,.8),0_0_28px_-8px_var(--og-water)]",
    csv: "dark:hover:border-ok/45 dark:hover:shadow-[0_18px_40px_-14px_rgba(0,0,0,.8),0_0_28px_-8px_var(--og-ok)]",
    json: "dark:hover:border-accent/45 dark:hover:shadow-[0_18px_40px_-14px_rgba(0,0,0,.8),0_0_28px_-8px_var(--og-accent)]",
} as const;

interface FileRow {
    href: string;
    name: string;
    sub: string;
    /** Downloads get the download icon; documents open in a new tab */
    open?: boolean;
}

function FileGroup({ kind, ext, title, meta, rows, footer }: { kind: keyof typeof EXT_STYLES; ext: string; title: string; meta: string; rows: FileRow[]; footer?: ReactNode }) {
    return (
        <div
            className={cx(
                "flex h-full flex-col rounded-2xl glass-card p-2",
                "dark:bg-[linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.015))]",
                EXT_HOVER[kind],
            )}
        >
            <div className="flex items-center gap-3 border-b border-line/60 px-3 pb-3.5 pt-2.5">
                <span className={cx("grid size-10 flex-none place-items-center rounded-xl text-center font-mono text-[9.5px] font-semibold uppercase leading-[1.1] shadow-xs", EXT_STYLES[kind])}>
                    {ext}
                </span>
                <div className="min-w-0">
                    <b className="block text-[15px] font-semibold text-ink km:font-khmer">{title}</b>
                    <span className="block font-mono text-[11px] text-ink-3">{meta}</span>
                </div>
            </div>
            <ul className="m-0 mt-1.5 grid list-none gap-0.5 p-0">
                {rows.map((r) => (
                    <li key={r.href}>
                        <a
                            href={r.href}
                            {...(r.open ? { target: "_blank", rel: "noopener noreferrer" } : { download: true })}
                            className="group/row flex items-center gap-3 rounded-xl px-3 py-2.5 no-underline transition-colors hover:bg-surface-2/70"
                        >
                            <div className="min-w-0 flex-1">
                                <span className="block truncate font-mono text-[13px] font-medium text-ink transition-colors group-hover/row:text-accent">{r.name}</span>
                                <span className="block truncate text-[12.5px] text-ink-3 km:font-khmer">{r.sub}</span>
                            </div>
                            <Icon name={r.open ? "ext" : "download"} className="size-4 flex-none text-ink-3 transition-colors group-hover/row:text-accent" />
                        </a>
                    </li>
                ))}
            </ul>
            {footer && <div className="mt-auto px-3 pb-2 pt-3">{footer}</div>}
        </div>
    );
}

export function Downloads() {
    const { t } = useI18n();
    return (
        <section className={cx(washBand, "overflow-hidden")} id="downloads">
            <Parallax speed={0.4} className="pointer-events-none absolute -right-24 -top-16" aria-hidden="true">
                <div className="size-100 rounded-full bg-accent/10 blur-[90px]" />
            </Parallax>
            <Parallax speed={-0.2} className="pointer-events-none absolute -bottom-24 left-10" aria-hidden="true">
                <div className="size-80 rounded-full bg-water/10 blur-[80px]" />
            </Parallax>
            <GlowEdge position="top" tone="water" />
            <div className={cx(wrap, "relative")}>
                <SectionHead kicker={t("downloads.kicker")} title={t("downloads.title")} intro={t("downloads.intro")} />
                <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:grid-cols-3">
                    <Reveal delay={0}>
                        <FileGroup
                            kind="geo"
                            ext="geo json"
                            title={t("downloads.groupGeo")}
                            meta="GeoJSON · WGS84"
                            rows={[
                                { href: "/api/boundaries/raw/provinces.geojson", name: "province.geojson", sub: t("downloads.polygons", { n: 25 }) },
                                { href: "/api/boundaries/raw/districts.geojson", name: "district.geojson", sub: t("downloads.polygons", { n: 197 }) },
                                { href: "/api/boundaries/raw/communes.geojson", name: "commune.geojson", sub: t("downloads.polygons", { n: "1,633" }) },
                            ]}
                        />
                    </Reveal>
                    <Reveal delay={90}>
                        <FileGroup
                            kind="csv"
                            ext="csv"
                            title={t("downloads.groupCsv")}
                            meta="CSV · UTF-8"
                            rows={[
                                { href: "/data/CambodiaProvinceList.csv", name: "CambodiaProvinceList.csv", sub: t("downloads.provinceList") },
                                { href: "/data/CambodiaVillagesList.csv", name: "CambodiaVillagesList.csv", sub: t("downloads.allVillages") },
                            ]}
                        />
                    </Reveal>
                    <Reveal delay={180} className="md:col-span-2 lg:col-span-1">
                        <FileGroup
                            kind="json"
                            ext="dev"
                            title={t("downloads.groupTools")}
                            meta="Postman · llms.txt"
                            rows={[
                                { href: "/opengeo-cambodia.postman_collection.json", name: "postman_collection.json", sub: t("downloads.postmanSub") },
                                { href: "/llms.txt", name: "llms.txt", sub: t("downloads.llmsSub"), open: true },
                                { href: "/llms-full.txt", name: "llms-full.txt", sub: t("downloads.llmsFullSub"), open: true },
                            ]}
                            footer={<PostmanRunButton />}
                        />
                    </Reveal>
                </div>
            </div>
        </section>
    );
}

const TRY_COMMAND = `curl ${PROD_ORIGIN}/api/admin/provinces`;

export function Cta() {
    const { t } = useI18n();
    const { copy } = useToast();
    return (
        // Light: inverted ink band (black, white type).
        // Dark: instead of a glaring white slab, a deep teal→midnight band lit by brand glows, with light type.
        <section id="start" className="relative overflow-hidden bg-ink py-16 text-bg sm:py-22 dark:bg-[linear-gradient(120deg,#042f2e_0%,#061418_45%,#072029_100%)] dark:text-ink">
            {/* Dark mode: brand light pools + top rim */}
            <Parallax speed={0.35} className="pointer-events-none absolute -left-24 -top-32 hidden dark:block" aria-hidden="true">
                <div className="size-110 rounded-full bg-accent/25 blur-[100px]" />
            </Parallax>
            <Parallax speed={-0.2} className="pointer-events-none absolute -bottom-40 right-1/4 hidden dark:block" aria-hidden="true">
                <div className="size-96 rounded-full bg-water/20 blur-[100px]" />
            </Parallax>
            <GlowEdge position="top" />
            {/* Faint outline of Cambodia on the right, drifting against the band */}
            <Parallax speed={0.3} x={-0.05} minWidth={1024} className="pointer-events-none absolute -right-24 -top-1/4 h-[150%]" aria-hidden="true">
                <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="h-full w-auto opacity-[0.16] dark:opacity-[0.28]">
                    <path d={COUNTRY_D} className="fill-none stroke-bg dark:stroke-accent" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                </svg>
            </Parallax>
            <div className={cx(wrap, "relative grid items-center gap-8 lg:grid-cols-[1.35fr_1fr]")}>
                <Reveal from="words" className="min-w-0">
                    <div data-word="" className="mb-3 inline-flex items-center gap-2 rounded-full border border-bg/20 bg-bg/10 px-3 py-1 font-mono text-[11px] font-medium text-bg/85 dark:border-accent/30 dark:bg-accent/10 dark:text-accent">
                        <span className="size-1.5 rounded-full bg-ok animate-pulse" />
                        <span>OpenGeo Cambodia API · Ready for Production</span>
                    </div>
                    <h2 className="mb-2.5 mt-0 font-display text-[clamp(26px,3.2vw,38px)] font-bold leading-[1.15] tracking-tight km:font-khmer km:tracking-normal km:text-[clamp(26px,3.2vw,36px)] km:font-semibold km:leading-[1.4]"><Words text={t("cta.title")} start={1} /></h2>
                    <p className="m-0 max-w-[38em] opacity-75 dark:text-ink-2 dark:opacity-100">{t("cta.body")}</p>
                    {/* The promise above, as something to paste right now */}
                    <button
                        type="button"
                        onClick={() => copy(TRY_COMMAND)}
                        aria-label={`${t("common.copy")}: ${TRY_COMMAND}`}
                        className="group/cmd mt-6 flex w-full max-w-[42rem] cursor-pointer items-center gap-3 rounded-xl border border-bg/15 bg-bg/5 px-4 py-3 text-left font-mono text-[13px] text-bg/90 transition-colors hover:border-bg/35 hover:bg-bg/10 dark:border-line-2 dark:bg-white/5 dark:text-ink dark:hover:border-accent/50"
                    >
                        <span className="text-bg/45 dark:text-accent" aria-hidden="true">$</span>
                        <span className="min-w-0 flex-1 truncate">{TRY_COMMAND}</span>
                        <span className="inline-flex flex-none items-center gap-1.5 font-sans text-xs font-medium text-bg/60 group-hover/cmd:text-bg dark:text-ink-3 dark:group-hover/cmd:text-accent km:font-khmer [&_svg]:size-3.5">
                            <Icon name="copy" />
                            {t("common.copy")}
                        </span>
                    </button>
                </Reveal>
                <Reveal from="right" delay={120} className="flex flex-wrap gap-3 lg:justify-end">
                    <Link
                        className={cx(
                            btn,
                            "bg-bg text-ink hover:opacity-90",
                            "dark:bg-accent dark:font-semibold dark:text-[#04201d] dark:shadow-[0_8px_28px_-6px_var(--og-accent)] dark:hover:opacity-100 dark:hover:shadow-[0_10px_36px_-4px_var(--og-accent)]",
                        )}
                        to="/docs"
                    >
                        {t("cta.docs")} <Icon name="arrow" />
                    </Link>
                    <Link
                        className={cx(
                            btn,
                            "border-bg/30! bg-bg/5 text-bg hover:border-bg/60! hover:bg-bg/10",
                            "dark:border-line-2! dark:bg-white/5 dark:text-ink dark:backdrop-blur-md dark:hover:border-accent/60! dark:hover:text-accent",
                        )}
                        to="/map"
                    >
                        <Icon name="map" /> {t("cta.map")}
                    </Link>
                </Reveal>
            </div>
        </section>
    );
}
