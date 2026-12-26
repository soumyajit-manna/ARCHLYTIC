import 'dotenv/config';
import app from './app.js';
import { connectToDatabase } from './config/database.js';
import Notification from './models/Notification.js';
import AnalysisHistory from './models/AnalysisHistory.js';

const port = Number(process.env.PORT) || 5000;

if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET, 'utf8') < 32) {
  console.warn(
    '[auth] JWT_SECRET is missing or too short; authentication requests will be unavailable.',
  );
}
if (!process.env.GEMINI_API_KEY?.trim()) {
  console.warn('[ai] GEMINI_API_KEY is missing; AI assistant requests will be unavailable.');
}

const databaseConnected = await connectToDatabase();
if (databaseConnected) {
  await Notification.syncIndexes();
  if (process.env.NODE_ENV !== 'production') {
    await AnalysisHistory.syncIndexes();
  }
}

const server = app.listen(port, () => {
  console.info(`[server] ARCHLYTIC API listening on http://localhost:${port}`);
  if (process.env.NODE_ENV !== 'production') {
    console.info(`[server] Health check: http://localhost:${port}/api/health`);
  }
});

server.on('error', (error) => {
  console.error(`[server] Failed to start: ${error.message}`);
  process.exitCode = 1;
});
