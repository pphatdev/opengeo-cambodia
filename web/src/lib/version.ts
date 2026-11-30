import { version } from "../../../deno.json";

/** App version, read from deno.json so release bumps only change one place. "1.14.0" */
export const APP_VERSION: string = version;

/** Short label for badges: "v1.14" */
export const VERSION_LABEL = `v${APP_VERSION.split(".").slice(0, 2).join(".")}`;
