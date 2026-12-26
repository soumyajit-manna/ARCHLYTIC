import mongoose from 'mongoose';

const initialRetryDelayMs = 1000;
const maxRetryDelayMs = 30000;

let retryTimer;
let retryDelayMs = initialRetryDelayMs;

function scheduleReconnect(uri) {
  if (retryTimer) return;

  const delay = retryDelayMs;
  retryDelayMs = Math.min(retryDelayMs * 2, maxRetryDelayMs);
  console.warn(`[database] Retrying MongoDB connection in ${delay / 1000}s.`);

  retryTimer = setTimeout(async () => {
    retryTimer = undefined;
    await connectToDatabase(uri);
  }, delay);
  retryTimer.unref();
}

export async function connectToDatabase(uri = process.env.MONGODB_URI) {
  if (!uri) {
    console.warn(
      '[database] MONGODB_URI is not configured; starting without a database connection.',
    );
    return false;
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    retryDelayMs = initialRetryDelayMs;
    console.info(`[database] Connected to MongoDB (${mongoose.connection.name}).`);
    return true;
  } catch (error) {
    console.error(
      `[database] MongoDB connection failed (${error.name}). Check MONGODB_URI and database accessibility.`,
    );
    scheduleReconnect(uri);
    return false;
  }
}
