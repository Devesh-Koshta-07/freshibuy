import mongoose from "mongoose";

const mongodbUrl = process.env.MONGODB_URL ?? process.env.MONGODB_URI;

if (!mongodbUrl) {
  throw new Error("Please define MONGODB_URL (or MONGODB_URI) in .env.local");
}

type MongooseCache = {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
};

const globalWithMongoose = globalThis as typeof globalThis & { mongoose?: MongooseCache };

const cached: MongooseCache =
  globalWithMongoose.mongoose ?? (globalWithMongoose.mongoose = { conn: null, promise: null });

const connectDB = async () => {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(mongodbUrl, {
        bufferCommands: false,
        serverSelectionTimeoutMS: 10_000,
        // ── Connection Pool Tuning (million-scale) ──
        maxPoolSize: 50,          // max concurrent DB connections
        minPoolSize: 5,           // keep warm connections ready
        maxIdleTimeMS: 30_000,    // close idle connections after 30s
        connectTimeoutMS: 10_000, // fail fast on unreachable DB
        socketTimeoutMS: 45_000,  // timeout for slow queries
      })
      .catch((error) => {
        cached.promise = null;
        throw error;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
};

export default connectDB;
