import { AppError, NotFoundError } from '../lib/errors.js';
import { sendError } from '../lib/response.js';

export function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found.`));
}

export function createErrorHandler({ isProduction = false } = {}) {
  return function errorHandler(err, _req, res, _next) {
    if (err instanceof AppError) {
      return sendError(res, {
        statusCode: err.statusCode,
        code: err.code,
        message: err.message,
        details: err.details,
      });
    }

    // Handle malformed JSON bodies cleanly
    if (err?.type === 'entity.parse.failed') {
      return sendError(res, {
        statusCode: 400,
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body.',
      });
    }

    const statusCode = Number(err?.statusCode || err?.status) || 500;
    const message = isProduction
      ? 'An internal server error occurred.'
      : err?.message || 'An unexpected server error occurred.';

    if (!isProduction && statusCode >= 500) {
      console.error('[AURA API Error]', err);
    }

    return sendError(res, {
      statusCode,
      code: 'INTERNAL_ERROR',
      message,
    });
  };
}
