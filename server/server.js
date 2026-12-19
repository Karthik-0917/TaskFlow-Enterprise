import { env } from './src/config/env.js';
import { connectDatabase, disconnectDatabase } from './src/config/db.js';
import { createApp } from './src/app.js';
import { seedIfEmpty } from './src/utils/seed.js';

let httpServer = null;

async function startServer() {
  try {
    await connectDatabase();
    if (env.useInMemoryDb) {
      console.log('[DB] Connected to in-memory MongoDB');
    }

    if (env.useInMemoryDb || env.autoSeedIfEmpty) {
      await seedIfEmpty();
    }

    const app = createApp();
    httpServer = app.listen(env.port, () => {
      console.log(`[API] TaskFlow Enterprise server listening on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error(`[Startup Error] ${err.message}`);
    process.exit(1);
  }
}

async function shutdown(signal) {
  console.log(`[API] Received ${signal}. Shutting down gracefully...`);
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
