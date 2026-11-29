import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// A single .env, at the monorepo root (scripts run from apps/api)
config({ path: '../../.env' });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
