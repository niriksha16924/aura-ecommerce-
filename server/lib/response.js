/**
 * Standard API JSON envelope helpers used across all /api/v1 endpoints.
 */
export function sendSuccess(res, data = null, statusCode = 200, meta = {}) {
  return res.status(statusCode).json({
    ok: true,
    data,
    meta: {
      requestId: res.locals.requestId || null,
      timestamp: new Date().toISOString(),
      ...meta,
    },
  });
}

export function sendError(res, { statusCode = 500, code = 'INTERNAL_ERROR', message, details = null }) {
  return res.status(statusCode).json({
    ok: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
    meta: {
      requestId: res.locals.requestId || null,
      timestamp: new Date().toISOString(),
    },
  });
}
