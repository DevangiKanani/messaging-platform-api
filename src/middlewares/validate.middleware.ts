import { NextFunction, Request, RequestHandler, Response } from 'express';
import Joi from 'joi';
import { AppError } from '../utils/appError';

interface ValidationSchemas {
  body?: Joi.ObjectSchema;
  params?: Joi.ObjectSchema;
  query?: Joi.ObjectSchema;
}

interface ValidationDetail {
  location: 'body' | 'params' | 'query';
  field: string;
  message: string;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const details: ValidationDetail[] = [];

    if (schemas.params) {
      const { value, error } = schemas.params.validate(req.params, {
        abortEarly: false,
        allowUnknown: false
      });
      if (error) {
        for (const item of error.details) {
          details.push({
            location: 'params',
            field: item.path.join('.'),
            message: item.message
          });
        }
      } else {
        req.params = value;
      }
    }

    if (schemas.query) {
      const { value, error } = schemas.query.validate(req.query, {
        abortEarly: false,
        allowUnknown: false,
        convert: true
      });
      if (error) {
        for (const item of error.details) {
          details.push({
            location: 'query',
            field: item.path.join('.'),
            message: item.message
          });
        }
      } else {
        req.query = value;
      }
    }

    if (schemas.body) {
      const { value, error } = schemas.body.validate(req.body, {
        abortEarly: false,
        allowUnknown: false
      });
      if (error) {
        for (const item of error.details) {
          details.push({
            location: 'body',
            field: item.path.join('.'),
            message: item.message
          });
        }
      } else {
        req.body = value;
      }
    }

    if (details.length > 0) {
      next(AppError.badRequest('Request validation failed', 'VALIDATION_ERROR', details));
      return;
    }

    next();
  };
}
