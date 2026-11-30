import adminMd from "../content/api-admin.md?raw";
import boundariesMd from "../content/api-boundaries.md?raw";
import geocodingMd from "../content/api-geocoding.md?raw";
import systemMd from "../content/api-system.md?raw";
import { EndpointCard } from "../EndpointCard";
import { ENDPOINTS, type EndpointGroup } from "../endpoints";
import { Markdown } from "../Markdown";

const GROUP_MD: Record<EndpointGroup, string> = {
    admin: adminMd,
    boundaries: boundariesMd,
    geocode: geocodingMd,
    system: systemMd,
};

/** One API reference chapter: the group intro and its endpoint cards. */
export function EndpointGroupSection({ group }: { group: EndpointGroup }) {
    return (
        <section id={group}>
            <Markdown content={GROUP_MD[group]} />
            {ENDPOINTS.filter((e) => e.group === group).map((ep) => (
                <EndpointCard key={ep.id} ep={ep} />
            ))}
        </section>
    );
}
