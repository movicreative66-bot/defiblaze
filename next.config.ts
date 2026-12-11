import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // 100% static site: `next build` writes everything to /out.
  output: "export",
  // Emits /es/uni/index.html so any static host resolves /es/uni/ without rewrites.
  trailingSlash: true,
  // The default image optimizer needs a server; we only ship SVG/PNG assets as-is.
  images: { unoptimized: true },
  // Cache Components and Partial Prefetching are not supported with `output: 'export'`
  // (see node_modules/next/dist/docs/app/guides/static-exports.md).
  cacheComponents: false,
  partialPrefetching: false,
  experimental: {
    // Two root layouts ("/" and "/[locale]") → one global 404 page (src/app/global-not-found.tsx).
    globalNotFound: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
