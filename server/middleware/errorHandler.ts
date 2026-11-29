import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import type { ProblemDetails } from '../../src/types/contracts.ts';
import { pickServerLocale } from '../services/ai/localePrompt.ts';
import { structuredLogger } from '../services/logger.ts';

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
  const reqLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;
  next(
    new ApiProblemError({
      status: 404,
      code: 'RESOURCE_NOT_FOUND',
      title: pickServerLocale(reqLocale, {
        pt: 'Recurso não encontrado',
        en: 'Resource not found',
        fr: 'Ressource introuvable',
      }),
      detail: pickServerLocale(reqLocale, {
        pt: `O endpoint ${req.method} ${req.path} não existe nesta versão da API.`,
        en: `The endpoint ${req.method} ${req.path} does not exist in this API version.`,
        fr: `Le point de terminaison ${req.method} ${req.path} n’existe pas dans cette version de l’API.`,
      }),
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
  const reqLocale = req.header('x-kudula-locale') || req.authUser?.preferences?.locale;

  if (err instanceof ZodError) {
    const body: ProblemDetails = {
      type: 'https://kudula.ao/problems/validation_error',
      title: pickServerLocale(reqLocale, {
        pt: 'Dados de entrada inválidos',
        en: 'Invalid input data',
        fr: 'Données d’entrée invalides',
      }),
      status: 422,
      detail: pickServerLocale(reqLocale, {
        pt: 'Um ou mais campos enviados não cumprem o contrato esperado.',
        en: 'One or more submitted fields do not match the expected contract.',
        fr: 'Un ou plusieurs champs envoyés ne respectent pas le format attendu.',
      }),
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
    if (err.status >= 500) {
      structuredLogger.error('http.api_problem_error', {
        requestId,
        userId: req.authUser?.id,
        method: req.method,
        path: req.originalUrl,
        status: err.status,
        errorCode: err.code,
        message: err.title,
      });
    }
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

  // Never leak raw stack traces, credentials, or internal server details to client or logs
  structuredLogger.error('http.unhandled_error', {
    requestId,
    userId: req.authUser?.id,
    method: req.method,
    path: req.originalUrl,
    status: 500,
    errorCode: 'INTERNAL_ERROR',
    meta: {
      error: err instanceof Error ? { name: err.name, message: err.message } : { type: typeof err },
    },
  });
  const fallback: ProblemDetails = {
    type: 'https://kudula.ao/problems/internal_error',
    title: pickServerLocale(reqLocale, {
      pt: 'Erro interno do servidor',
      en: 'Internal server error',
      fr: 'Erreur interne du serveur',
    }),
    status: 500,
    detail: pickServerLocale(reqLocale, {
      pt: 'Ocorreu um erro inesperado ao processar o pedido. Tente novamente ou contacte o suporte.',
      en: 'An unexpected error occurred while processing your request. Please try again or contact support.',
      fr: 'Une erreur inattendue est survenue lors du traitement de votre requête. Veuillez réessayer ou contacter le support.',
    }),
    instance: req.originalUrl,
    code: 'INTERNAL_ERROR',
    requestId,
  };
  res.status(500).type('application/problem+json').json(fallback);
}
