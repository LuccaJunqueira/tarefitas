import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@tarefitas/core', '@tarefitas/ui'],
};

export default nextConfig;
