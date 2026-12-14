import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["node-id3", "archiver"],
  experimental: {
    turbopackPluginRuntimeStrategy: "forceWorkerThreads",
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

export default nextConfig;
