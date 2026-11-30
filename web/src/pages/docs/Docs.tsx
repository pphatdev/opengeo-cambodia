import { useMemo, useState, type ReactNode } from "react";
import { Nav } from "../../components/Nav";
import { useSeo } from "../../components/Seo";
import { useI18n } from "../../i18n";
import { PROD_ORIGIN } from "../../lib/api";
import { COVERS } from "../../lib/covers";
import { ChapterFrame, ChapterRail, HandbookMasthead, ReadingProgress } from "./Handbook";
import { chapterOf, spyIds, useHandbook, useScrollSpy } from "./outline";
import { Sidebar } from "./Sidebar";
import {
    IntroductionSection,
    QuickstartSection,
    ConceptsSection,
    ResponsesSection,
    RateLimitsSection,
    BestPracticesSection,
    EndpointGroupSection,
    AdminModelSection,
    BoundaryModelSection,
    GeocodeModelSection,
    DownloadsSection,
    LlmsSection,
    SourceSection,
} from "./sections";

/** Chapter id → its content. Order and numbering come from the handbook outline in outline.ts. */
const CONTENT: Record<string, () => ReactNode> = {
    introduction: () => <IntroductionSection />,
    quickstart: () => <QuickstartSection />,
    concepts: () => <ConceptsSection />,
    responses: () => <ResponsesSection />,
    "rate-limits": () => <RateLimitsSection />,
    "best-practices": () => <BestPracticesSection />,
    admin: () => <EndpointGroupSection group="admin" />,
    boundaries: () => <EndpointGroupSection group="boundaries" />,
    geocode: () => <EndpointGroupSection group="geocode" />,
    system: () => <EndpointGroupSection group="system" />,
    "model-admin": () => <AdminModelSection />,
    "model-boundary": () => <BoundaryModelSection />,
    "model-geocode": () => <GeocodeModelSection />,
    downloads: () => <DownloadsSection />,
    llms: () => <LlmsSection />,
    source: () => <SourceSection />,
};

export default function Docs() {
    const { t, lang } = useI18n();
    const [menuOpen, setMenuOpen] = useState(false);
    const { parts, chapters } = useHandbook();
    const active = useScrollSpy(spyIds(chapters));
    const current = chapterOf(chapters, active);

    // The chapters don't depend on scroll position: keep them out of scroll-spy re-renders
    const body = useMemo(
        () =>
            chapters.map((c, i) => (
                <ChapterFrame key={c.id} chapter={c} prev={chapters[i - 1]} next={chapters[i + 1]}>
                    {CONTENT[c.id]?.()}
                </ChapterFrame>
            )),
        [chapters],
    );

    useSeo({
        title: t("meta.docsTitle"),
        description: t("meta.docsDesc"),
        canonical: lang === "km" ? `${PROD_ORIGIN}/docs?lang=km` : `${PROD_ORIGIN}/docs`,
        type: "article",
        image: COVERS.docs,
    });

    return (
        <div className="leading-[1.7] [--font-display:var(--font-docs-display)]">
            <Nav variant="docs" menuOpen={menuOpen} onMenu={() => setMenuOpen((o) => !o)} />
            <ReadingProgress />
            <div className="mx-auto grid max-w-340 grid-cols-[minmax(0,1fr)] gap-0 px-6 max-sm:px-4 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-14 xl:grid-cols-[260px_minmax(0,1fr)_200px] xl:gap-12">
                <Sidebar
                    parts={parts}
                    active={active}
                    current={current}
                    total={chapters.length}
                    open={menuOpen}
                    onNavigate={() => setMenuOpen(false)}
                />
                <main className="min-w-0 pb-10 pt-8 lg:pt-12">
                    <HandbookMasthead parts={parts} total={chapters.length} />
                    {body}
                </main>
                <ChapterRail chapter={current} total={chapters.length} active={active} />
            </div>
        </div>
    );
}
