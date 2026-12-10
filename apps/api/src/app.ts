import express from 'express';
import { errorHandler, notFoundHandler } from './common/errorHandler';
import { healthRouter } from './modules/health/health.routes';

export const app = express();

app.use(express.json());
app.use('/health', healthRouter);
app.use(notFoundHandler);
app.use(errorHandler);
