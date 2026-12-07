import { ValidationError } from '../lib/errors.js';

/**
 * Validates req.body against a Zod schema and replaces req.body with parsed data.
 */
export function validateBody(schema) {
  return function bodyValidator(req, _res, next) {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(
        new ValidationError(
          'Invalid request payload.',
          result.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          }))
        )
      );
    }
    req.body = result.data;
    return next();
  };
}

/**
 * Validates req.query against a Zod schema and attaches req.validatedQuery.
 */
export function validateQuery(schema) {
  return function queryValidator(req, _res, next) {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      return next(
        new ValidationError(
          'Invalid query parameters.',
          result.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          }))
        )
      );
    }
    req.validatedQuery = result.data;
    return next();
  };
}
