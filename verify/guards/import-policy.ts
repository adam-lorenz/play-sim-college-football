export const assertTestImports = ['node:assert', 'node:assert/strict'];

export const infrastructurePackages = [
  '@aws-sdk/client-s3', '@hono/node-server', '@neondatabase/serverless', '@prisma/client',
  'axios', 'better-sqlite3', 'cross-fetch', 'drizzle-orm', 'express', 'fastify',
  'fs-extra', 'glob', 'got', 'hono', 'ioredis', 'knex', 'mongodb', 'mongoose',
  'mysql', 'mysql2', 'node-fetch', 'pg', 'postgres', 'redis', 'sequelize',
  'sqlite3', 'superagent', 'typeorm', 'undici',
];

export const domainTestFiles = ['src/domain/**/*.{test,spec}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'];

export const testFilePattern = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
