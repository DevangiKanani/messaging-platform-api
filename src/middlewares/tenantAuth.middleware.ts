import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/appError';

const MAX_TENANT_ID_LENGTH = 100;

export function requireTenantHeader(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const rawTenantId = req.header('x-tenant-id');
  const tenantId = rawTenantId?.trim();

  if (!tenantId) {
    next(AppError.unauthorized('Missing x-tenant-id header', 'MISSING_TENANT_HEADER'));
    return;
  }

  if (tenantId.length > MAX_TENANT_ID_LENGTH) {
    next(
      AppError.badRequest(
        `x-tenant-id header must not exceed ${MAX_TENANT_ID_LENGTH} characters`,
        'INVALID_TENANT_HEADER'
      )
    );
    return;
  }

  req.tenantId = tenantId;
  next();
}

export function optionalTenantHeader(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const rawTenantId = req.header('x-tenant-id');
  if (rawTenantId === undefined) {
    next();
    return;
  }

  const tenantId = rawTenantId.trim();
  if (!tenantId || tenantId.length > MAX_TENANT_ID_LENGTH) {
    next(
      AppError.badRequest(
        'Invalid x-tenant-id header value',
        'INVALID_TENANT_HEADER'
      )
    );
    return;
  }

  req.tenantId = tenantId;
  next();
}
