import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

// Un seul .env, à la racine du monorepo (les scripts tournent depuis apps/api)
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
