import { Router } from 'express';
import { HttpError } from '../../middleware/error-handler.js';
import { loginSchema } from './auth.schemas.js';
import { createAuthenticationMiddleware } from './auth.middleware.js';
import type { AuthMembershipContext, LoginResult } from './auth.types.js';
import type { LoginInput } from './auth.schemas.js';
import type { PermissionConfiguration } from '../permissions/permission-template.schemas.js';

export interface AuthOperations {
  login(input: LoginInput): Promise<LoginResult>;
  authenticate(token: string): Promise<AuthMembershipContext>;
}

export function createAuthRouter(
  operations: AuthOperations,
  loadCurrentPermissions?: (context: AuthMembershipContext) => Promise<PermissionConfiguration | null>,
): Router {
  const router = Router();
  const authenticate = createAuthenticationMiddleware((token) => operations.authenticate(token));

  router.post('/login', async (request, response, next) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      next(parsed.error);
      return;
    }
    try {
      response.status(200).json({ success: true, data: await operations.login(parsed.data) });
    } catch (error) {
      next(error);
    }
  });

  router.get('/me', authenticate, async (request, response, next) => {
    const context = request.authContext;
    if (!context) {
      next(new HttpError(401, 'Authentication required'));
      return;
    }
    try {
      const permissions = context.membershipType === 'OWNER' ? null : await loadCurrentPermissions?.(context) ?? null;
      response.status(200).json({
        success: true,
        data: {
          user: context.user,
          membership: {
            id: context.id,
            userId: context.userId,
            organizationId: context.organizationId,
            membershipType: context.membershipType,
            status: context.status,
            permissionTemplateId: context.permissionTemplateId,
          },
          organization: { id: context.organizationId, name: context.organizationName, slug: context.organizationSlug },
          permissions,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  // Exported as a router helper for owner-only endpoints in subsequent modules.
  return router;
}
