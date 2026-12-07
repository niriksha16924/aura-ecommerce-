import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createApiV1Router } from './routes/index.js';

/**
 * Builds and configures the Express application.
 * Accepts optional dependency overrides for clean unit/integration testing.
 */
export function createApp({ config = env, routesDeps = {} } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / server-to-server requests with no Origin header
        if (!origin) return callback(null, true);
        if (config.corsOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      ok: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests, please try again shortly.',
      },
    },
  });

  app.use('/api', apiLimiter);
  app.use('/api/v1', createApiV1Router(routesDeps));

  app.use(notFoundHandler);
  app.use(createErrorHandler({ isProduction: config.isProduction }));

  return app;
}
