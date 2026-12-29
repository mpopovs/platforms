import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ['puppeteer', 'better-sqlite3'],
  experimental: {
    serverActions: {
      // 3D model files of up to 50MB are sent through a server action.
      bodySizeLimit: '55mb',
    },
  },
};

export default nextConfig;
