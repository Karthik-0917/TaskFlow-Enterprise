import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';

if (nodeEnv === 'production') {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required in production.');
  }
  if (
    !process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD ||
    process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD.trim().length < 8
  ) {
    throw new Error(
      'BOOTSTRAP_SUPER_ADMIN_PASSWORD environment variable (min 8 chars) is required in production.'
    );
  }
}

const defaultDevCorsOrigins =
  'http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174';

const rawCorsOrigin =
  process.env.CORS_ORIGIN || (nodeEnv === 'production' ? '' : defaultDevCorsOrigins);

const parsedCorsOrigins = rawCorsOrigin
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// In local development/test, ensure both primary and fallback Vite dev ports are explicitly allowed
const corsOrigins =
  nodeEnv === 'production'
    ? parsedCorsOrigins
    : Array.from(
        new Set([
          ...parsedCorsOrigins,
          'http://localhost:5173',
          'http://localhost:5174',
          'http://127.0.0.1:5173',
          'http://127.0.0.1:5174',
        ])
      );

export function maskMongoUri(uri = '') {
  if (!uri) return '(not set)';
  return uri.replace(/(mongodb(?:\+srv)?:\/\/)([^:@/]+):([^@/]+)@/i, '$1***:***@');
}

export const env = {
  nodeEnv,
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/taskflow_enterprise',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  autoSeedIfEmpty: process.env.AUTO_SEED_IF_EMPTY === 'true',
  demoSeedPassword: process.env.DEMO_SEED_PASSWORD || '',
  jwtSecret:
    nodeEnv === 'production'
      ? process.env.JWT_SECRET
      : process.env.JWT_SECRET || 'taskflow-dev-secret-change-in-production-2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.COOKIE_NAME || 'taskflow_token',
  corsOrigin: rawCorsOrigin,
  corsOrigins,
  bootstrapSuperAdmin: {
    name: process.env.BOOTSTRAP_SUPER_ADMIN_NAME || 'Platform Administrator',
    email: process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL || 'superadmin@taskflow-demo.local',
    password: process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD || '',
  },
};
