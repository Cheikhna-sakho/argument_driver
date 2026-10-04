import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';

// Charge le .env racine du monorepo (Next ne lit par défaut que celui de apps/web)
loadEnvConfig(path.resolve(__dirname, '../..'));

const nextConfig: NextConfig = {};

export default nextConfig;
