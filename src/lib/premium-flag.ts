/**
 * The Premium button stays hidden unless NEXT_PUBLIC_PREMIUM_ENABLED is exactly "true", so the offer is not shown before
 * people can actually pay. Kept apart from premium.ts because Next inlines this value at build time, while premium.ts also
 * runs on Cloudflare Pages Functions, where `process` does not exist.
 */
export const PREMIUM_ENABLED = process.env.NEXT_PUBLIC_PREMIUM_ENABLED === "true";
