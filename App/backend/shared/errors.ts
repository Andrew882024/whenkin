import type { ErrorRequestHandler } from 'express';
import { Problem } from './validation.js';

/**
 * Turn known validation and JSON parser errors into safe API responses.
 * Hide unexpected error details; delegate to Express if headers were already sent.
 * @returns The sent JSON error response, or no value after delegating to Express.
 */
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }
  if (error instanceof Problem) {
    return res.status(error.status).json({ error: error.message });
  }
  const type = error && typeof error === 'object' && 'type' in error ? error.type : '';
  if (type === 'entity.too.large') {
    return res.status(413).json({ error: 'This request is too large. Please choose fewer dates.' });
  }
  if (type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The information could not be read. Please try again.' });
  }
  return res
    .status(503)
    .json({ error: 'Your change could not be saved. Please try again in a moment.' });
};
