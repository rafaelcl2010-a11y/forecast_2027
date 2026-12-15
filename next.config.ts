import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* A página usa `export const dynamic = "force-dynamic"`: o dashboard deve
     refletir o banco imediatamente após `db:seed`. Cache Components e
     Partial Prefetching são incompatíveis com essa configuração de rota. */
  cacheComponents: false,
  partialPrefetching: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
