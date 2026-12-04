import type { NextConfig } from "next";

// Cache Components is off: this is a single-user, SQLite-backed app and every
// page renders dynamically (`export const dynamic = "force-dynamic"`).
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  outputFileTracingIncludes: { "/**": ["./data/snapshot/**", "./data/curated/**"] },
};

export default nextConfig;
