import type { RequestHandler } from 'express';
import { HttpError } from '../../middleware/error-handler.js';
import type { AuthMembershipContext } from './auth.types.js';
import type { PermissionConfiguration } from '../permissions/permission-template.schemas.js';

declare global {
  namespace Express {
    interface Request {
      authContext?: AuthMembershipContext;
      currentPermissions?: PermissionConfiguration;
    }
  }
}

export function createAuthenticationMiddleware(
  authenticate: (token: string) => Promise<AuthMembershipContext>,
): RequestHandler {
  return async (request, _response, next) => {
    const authorization = request.header('authorization');
    const match = authorization?.match(/^Bearer\s+(.+)$/i);
    if (!match?.[1]) {
      next(new HttpError(401, 'Bearer access token required'));
      return;
    }
    try {
      request.authContext = await authenticate(match[1]);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requireOwner: RequestHandler = (request, _response, next) => {
  if (!request.authContext) {
    next(new HttpError(401, 'Authentication required'));
    return;
  }
  if (request.authContext.membershipType !== 'OWNER') {
    next(new HttpError(403, 'Organization owner access required'));
    return;
  }
  next();
};
