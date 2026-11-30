import denoConfig from "../deno.json" with { type: "json" };

/** App version from deno.json, the single source for release bumps. */
export const APP_VERSION: string = denoConfig.version;
