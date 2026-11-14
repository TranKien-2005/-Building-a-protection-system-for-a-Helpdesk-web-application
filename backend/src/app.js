import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { config } from './config/index.js';
import { errorHandler, notFoundHandler, requestLogger } from './middlewares/core.js';
import { globalLimiter } from './middlewares/rateLimit.js';
import routes from './routes/index.js';
import { openApiSpec } from './utils/openapi.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', config.trustProxy);
  app.use(requestLogger);

  // SECURITY_HEADERS=full: helmet với CSP chặt (API chỉ trả JSON). minimal: không thêm header nào.
  if (config.securityHeaders === 'full') {
    app.use(
      helmet({
        contentSecurityPolicy: {
          directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
        },
        crossOriginResourcePolicy: { policy: 'same-site' },
      }),
    );
  } else {
    app.use((_req, res, next) => {
      res.setHeader('X-Powered-By', 'Express');
      next();
    });
  }

  const wildcard = config.corsOrigins.includes('*');
  app.use(
    cors({
      origin: wildcard ? true : config.corsOrigins,
      methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
      exposedHeaders: ['X-Request-ID', 'Location'],
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', globalLimiter);

  if (config.enableSwagger) {
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  }
  app.use('/api', routes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
