import { Fragment, useEffect, useRef, useState, type RefObject } from "react";
import { cx } from "./ui";

/* ==========================================================================
   Scroll storytelling helpers for the home page
   - <Words>: a heading that rises in word by word (inside any <Reveal>)
   - useScrollSteps: how many steps of a sequence the reader has scrolled past
   - <SectionRail>: fixed side rail showing which home section is being read
   All of it falls back to the finished state under prefers-reduced-motion.
   ========================================================================== */

function reducedMotion(): boolean {
    try {
        return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
        return false;
    }
}

/** Shared rAF-throttled scroll/resize subscription. */
function onScrollFrame(fn: () => void): () => void {
    let frame = 0;
    const run = () => {
        frame = 0;
        fn();
    };
    const schedule = () => {
        if (!frame) frame = requestAnimationFrame(run);
    };
    run();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", schedule);
        if (frame) cancelAnimationFrame(frame);
    };
}

/**
 * Splits text into words that animate in one after another when the nearest <Reveal> enters the viewport.
 * Use with `<Reveal from="words">` when the container itself shouldn't move.
 */
export function Words({ text, start = 0 }: { text: string; start?: number }) {
    const words = text.split(/(\s+)/);
    let i = start;
    return (
        <>
            {words.map((w, k) =>
                /^\s+$/.test(w) || !w ? (
                    <Fragment key={k}>{w}</Fragment>
                ) : (
                    <span key={k} data-word="" style={{ ["--word-i" as string]: i++ }}>
                        {w}
                    </span>
                ),
            )}
        </>
    );
}

/**
 * Number of steps (0…refs.length) whose element top has crossed a reading line.
 * Step i's line sits `stagger` of the viewport higher than step i-1's, so items laid out side by side
 * (same top) still light up one by one as you keep scrolling.
 */
export function useScrollSteps(refs: RefObject<(HTMLElement | null)[]>, { line = 0.88, stagger = 0.12 } = {}): number {
    const [count, setCount] = useState(0);
    useEffect(() => {
        const els = refs.current ?? [];
        if (reducedMotion()) {
            setCount(els.length);
            return;
        }
        return onScrollFrame(() => {
            const vh = window.innerHeight || 1;
            let n = 0;
            els.forEach((el, i) => {
                if (el && el.getBoundingClientRect().top < vh * (line - stagger * i)) n = i + 1;
            });
            setCount(n);
        });
    }, [refs, line, stagger]);
    return count;
}

export interface RailItem {
    id: string;
    label: string;
}

/**
 * Fixed rail on wide screens: one dot per home section, the current one highlighted,
 * and a line that fills as you read. Appears once the hero has scrolled away.
 */
export function SectionRail({ items, label }: { items: RailItem[]; label: string }) {
    const [active, setActive] = useState(-1);
    const fill = useRef<HTMLSpanElement | null>(null);

    useEffect(() => {
        return onScrollFrame(() => {
            const vh = window.innerHeight || 1;
            const els = items.map((it) => document.getElementById(it.id));
            const tops = els.map((el) => (el ? el.getBoundingClientRect().top : Infinity));
            let idx = -1;
            tops.forEach((top, i) => {
                if (top <= vh * 0.45) idx = i;
            });
            setActive(idx);
            // Overall progress from the first section's top to the last section's bottom
            const first = els[0];
            const last = els[els.length - 1];
            if (fill.current && first && last) {
                const start = first.getBoundingClientRect().top - vh * 0.45;
                const end = last.getBoundingClientRect().bottom - vh;
                const p = start >= 0 ? 0 : Math.min(1, -start / Math.max(1, -start + end));
                fill.current.style.transform = `scaleY(${p.toFixed(4)})`;
            }
        });
    }, [items]);

    return (
        <nav
            aria-label={label}
            className={cx(
                "fixed right-4 top-1/2 z-900 hidden -translate-y-1/2 transition-opacity duration-500 min-[1440px]:block",
                active < 0 ? "pointer-events-none opacity-0" : "opacity-100",
            )}
        >
            <div className="relative flex flex-col items-end gap-5 py-1">
                {/* Track + reading progress, centred on the dots */}
                <span aria-hidden="true" className="absolute bottom-2 right-[4.5px] top-2 w-px bg-line-2/70" />
                <span ref={fill} aria-hidden="true" className="absolute bottom-2 right-[4.5px] top-2 w-px origin-top scale-y-0 bg-accent" />
                {items.map((it, i) => {
                    const on = i === active;
                    return (
                        <a
                            key={it.id}
                            href={`#${it.id}`}
                            aria-current={on ? "location" : undefined}
                            className="group/rail relative flex items-center gap-3 no-underline"
                        >
                            {/* Label shows on hover/focus so it never sits on top of the content */}
                            <span
                                className={cx(
                                    "pointer-events-none whitespace-nowrap rounded-full glass-pill px-2.5 py-1 font-mono text-[11px] font-medium opacity-0 transition-all duration-200 group-hover/rail:translate-x-0 group-hover/rail:opacity-100 group-focus-visible/rail:opacity-100 translate-x-1 km:font-khmer",
                                    on ? "text-accent" : "text-ink-2",
                                )}
                            >
                                {it.label}
                            </span>
                            <span
                                className={cx(
                                    "relative z-1 block size-2.5 rounded-full border transition-all duration-300",
                                    on
                                        ? "scale-125 border-accent bg-accent shadow-[0_0_0_4px_var(--og-accent-soft)]"
                                        : i < active
                                          ? "border-accent bg-bg"
                                          : "border-line-2 bg-bg group-hover/rail:border-accent",
                                )}
                            />
                        </a>
                    );
                })}
            </div>
        </nav>
    );
}
