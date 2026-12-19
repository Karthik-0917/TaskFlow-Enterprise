import mongoose from 'mongoose';
import { env, maskMongoUri } from './env.js';

let memoryServer = null;

/**
 * Connects Mongoose to MongoDB (Atlas, local mongod, or optional in-memory server).
 * Fails fast with clear, credential-safe diagnostics when persistent MongoDB is unreachable.
 */
export async function connectDatabase(uriOverride) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  let targetUri = uriOverride || env.mongoUri;

  if (!uriOverride && env.useInMemoryDb) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    targetUri = memoryServer.getUri();
    console.log('[DB] Using ephemeral in-memory MongoDB instance (USE_IN_MEMORY_DB=true)');
  } else {
    if (!targetUri || !/^mongodb(\+srv)?:\/\//i.test(targetUri)) {
      throw new Error(
        'Invalid or missing MONGODB_URI. Expected a valid mongodb:// or mongodb+srv:// connection string in server/.env.'
      );
    }
    if (targetUri.includes('<db_username>') || targetUri.includes('<db_password>')) {
      throw new Error(
        'MONGODB_URI still contains placeholder values (<db_username>/<db_password>). Configure your actual MongoDB Atlas URI in server/.env.'
      );
    }
  }

  try {
    await mongoose.connect(targetUri, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 10000,
    });
    if (!uriOverride && !env.useInMemoryDb) {
      console.log(`[DB] Connected to persistent MongoDB: ${maskMongoUri(targetUri)}`);
    }
    return mongoose.connection;
  } catch (err) {
    const safeTarget = maskMongoUri(targetUri);
    throw new Error(
      `Failed to connect to MongoDB (${safeTarget}): ${err.message}. ` +
        'If using MongoDB Atlas, verify your MONGODB_URI credentials, database name, and Atlas Network Access IP allowlist.'
    );
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
