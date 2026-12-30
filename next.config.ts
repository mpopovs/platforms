import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || '',
  serverExternalPackages: ['puppeteer', 'better-sqlite3'],
  experimental: {
    serverActions: {
      // 3D model files of up to 50MB are sent through a server action.
      bodySizeLimit: '55mb',
    },
  },
};

export default nextConfig;
