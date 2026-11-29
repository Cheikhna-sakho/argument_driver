import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';

// Loads the .env at the monorepo root (by default Next only reads the one of apps/web)
loadEnvConfig(path.resolve(__dirname, '../..'));

const nextConfig: NextConfig = {};

export default nextConfig;
