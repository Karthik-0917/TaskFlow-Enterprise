import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import registrationRoutes from './routes/registrationRoutes.js';
import platformRoutes from './routes/platformRoutes.js';
import companyRoutes from './routes/companyRoutes.js';
import organizationRoutes from './routes/organizationRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import submissionRoutes from './routes/submissionRoutes.js';
import teamReportRoutes from './routes/teamReportRoutes.js';
import activityRoutes from './routes/activityRoutes.js';

export function createApp() {
  const app = express();

  const allowedOrigins = new Set(env.corsOrigins);
  const corsOptions = {
    origin(origin, callback) {
      // Permit non-browser requests (no Origin header) or explicitly allowlisted origins
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    optionsSuccessStatus: 204,
  };

  // Register CORS and preflight handling before security headers, parsers, and API routes
  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'taskflow-enterprise-api',
        timestamp: new Date().toISOString(),
      },
      message: 'Service healthy',
    });
  });

  app.use('/api/v1/company-registrations', registrationRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/platform', platformRoutes);
  app.use('/api/v1/company', companyRoutes);
  app.use('/api/v1', organizationRoutes);
  app.use('/api/v1/projects', projectRoutes);
  app.use('/api/v1/tasks', taskRoutes);
  app.use('/api/v1/submissions', submissionRoutes);
  app.use('/api/v1/team-reports', teamReportRoutes);
  app.use('/api/v1', activityRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
