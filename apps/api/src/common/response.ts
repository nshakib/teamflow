import type { Response } from 'express';

export const sendSuccess = (
  res: Response,
  data: unknown,
  message = 'OK',
  statusCode = 200,
) => res.status(statusCode).json({ success: true, message, data });

export const sendError = (
  res: Response,
  message: string,
  statusCode = 500,
  errors?: unknown,
) => res.status(statusCode).json({ success: false, message, ...(errors !== undefined ? { errors } : {}) });
