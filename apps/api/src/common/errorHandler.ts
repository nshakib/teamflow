import type { NextFunction, Request, Response } from 'express';
import { sendError } from './response';

export const notFoundHandler = (_req: Request, res: Response) => {
  return sendError(res, 'Not found', 404);
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  console.error(err);
  return sendError(res, 'Internal server error', 500);
};
