import { join } from 'node:path';
import type { NextConfig } from 'next';

const root = join(import.meta.dirname, '../..');
const config: NextConfig = {
  poweredByHeader: false,
  images: { unoptimized: true },
  transpilePackages: ['@poolwise/core'],
  turbopack: { root },
  outputFileTracingRoot: root,
};
export default config;
