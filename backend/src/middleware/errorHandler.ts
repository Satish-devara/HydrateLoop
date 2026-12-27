import type { NextFunction, Request, Response } from 'express';

/**
 * Central Express error handler that returns safe JSON messages
 * without leaking stack traces, internal paths, or API credentials.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const status =
    typeof err === 'object' &&
    err !== null &&
    'status' in err &&
    typeof (err as { status: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 500;

  if (status >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[HydrateLoop API Error]', err instanceof Error ? err.message : 'Unknown error');
  }

  res.status(status).json({
    error: status >= 500 ? 'Internal server error.' : 'Request could not be processed.',
  });
}
