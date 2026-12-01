import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import mongoose from 'mongoose';

export class HttpError extends Error {
  constructor(public readonly statusCode: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof ZodError) {
    response.status(400).json({ success: false, error: { message: 'Validation failed', details: error.flatten() } });
    return;
  }
  if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
    response.status(400).json({ success: false, error: { message: 'Invalid database input' } });
    return;
  }
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
    response.status(409).json({ success: false, error: { message: 'A record with this unique value already exists' } });
    return;
  }
  if (error instanceof HttpError) {
    response.status(error.statusCode).json({ success: false, error: { message: error.message } });
    return;
  }
  console.error('Unhandled request error', error);
  response.status(500).json({ success: false, error: { message: 'Internal server error' } });
};
