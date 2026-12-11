import { Router } from 'express';
import { sendSuccess } from '../../common/response';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  return sendSuccess(res, { status: 'up' });
});
