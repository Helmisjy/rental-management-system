import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@apexfleet/shared-types'],
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
};

export default nextConfig;
