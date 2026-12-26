import cors from 'cors';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import HttpError from './utils/HttpError.js';
import { isAllowedClientOrigin, resolveClientOrigin } from './utils/clientOrigin.js';
import authRouter from './routes/auth.js';
import analysisRouter from './routes/analysis.js';
import aiRouter from './routes/ai.js';
import comparisonRouter from './routes/comparison.js';
import githubRouter from './routes/github.js';
import healthRouter from './routes/health.js';
import savedRepositoriesRouter from './routes/savedRepositories.js';
import notificationsRouter from './routes/notifications.js';
import analysisHistoryRouter from './routes/analysisHistory.js';
import dependenciesRouter from './routes/dependencies.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();
const configuredClientOrigin = resolveClientOrigin();

if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      callback(null, isAllowedClientOrigin(
        origin,
        configuredClientOrigin,
        process.env.NODE_ENV,
      ));
    },
    credentials: true,
  }),
);
app.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    next();
    return;
  }

  const origin = req.get('origin');
  if (
    origin &&
    !isAllowedClientOrigin(origin, configuredClientOrigin, process.env.NODE_ENV)
  ) {
    next(new HttpError(403, 'Request origin is not allowed.'));
    return;
  }
  next();
});
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/github', githubRouter);
app.use('/api/analysis', analysisRouter);
app.use('/api/ai', aiRouter);
app.use('/api/comparison', comparisonRouter);
app.use('/api/saved-repositories', savedRepositoriesRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/analysis-history', analysisHistoryRouter);
app.use('/api/dependencies', dependenciesRouter);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
