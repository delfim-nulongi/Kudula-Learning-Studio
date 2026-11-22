import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import type { ProblemDetails } from '../../src/types/contracts.ts';

export class ApiProblemError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly title: string;
  public readonly type: string;
  public readonly errors?: Array<{ field: string; message: string }>;
  public readonly meta?: Record<string, unknown>;

  constructor(params: {
    status: number;
    code: string;
    title: string;
    detail: string;
    type?: string;
    errors?: Array<{ field: string; message: string }>;
    meta?: Record<string, unknown>;
  }) {
    super(params.detail);
    this.name = 'ApiProblemError';
    this.status = params.status;
    this.code = params.code;
    this.title = params.title;
    this.type = params.type ?? `https://kudula.ao/problems/${params.code.toLowerCase()}`;
    this.errors = params.errors;
    this.meta = params.meta;
  }
}

export function notFoundApiHandler(req: Request, _res: Response, next: NextFunction): void {
  next(
    new ApiProblemError({
      status: 404,
      code: 'RESOURCE_NOT_FOUND',
      title: 'Recurso não encontrado',
      detail: `O endpoint ${req.method} ${req.path} não existe nesta versão da API.`,
    }),
  );
}

export function rfc9457ErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = req.requestId ?? 'req_unknown';

  if (err instanceof ZodError) {
    const body: ProblemDetails = {
      type: 'https://kudula.ao/problems/validation_error',
      title: 'Dados de entrada inválidos',
      status: 422,
      detail: 'Um ou mais campos enviados não cumprem o contrato esperado.',
      instance: req.originalUrl,
      code: 'VALIDATION_ERROR',
      requestId,
      errors: err.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      })),
    };
    res.status(422).type('application/problem+json').json(body);
    return;
  }

  if (err instanceof ApiProblemError) {
    const body: ProblemDetails = {
      type: err.type,
      title: err.title,
      status: err.status,
      detail: err.message,
      instance: req.originalUrl,
      code: err.code,
      requestId,
      ...(err.errors ? { errors: err.errors } : {}),
      ...(err.meta ? { meta: err.meta } : {}),
    };
    res.status(err.status).type('application/problem+json').json(body);
    return;
  }

  // Never leak raw stack traces or internal server details to client
  console.error(`[Kudula API Error] requestId=${requestId}`, err);
  const fallback: ProblemDetails = {
    type: 'https://kudula.ao/problems/internal_error',
    title: 'Erro interno do servidor',
    status: 500,
    detail: 'Ocorreu um erro inesperado ao processar o pedido. Tente novamente ou contacte o suporte.',
    instance: req.originalUrl,
    code: 'INTERNAL_ERROR',
    requestId,
  };
  res.status(500).type('application/problem+json').json(fallback);
}
