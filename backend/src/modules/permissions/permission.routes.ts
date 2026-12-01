import { Router } from 'express';
import type { RequestHandler } from 'express';
import { requireOwner } from '../auth/auth.middleware.js';
import type { AuthOperations } from '../auth/auth.routes.js';
import { createAuthenticationMiddleware } from '../auth/auth.middleware.js';
import { createPermissionControllers } from './permission.controller.js';
import type { PermissionService } from './permission.service.js';

export function createRbacRouter(service: PermissionService, auth: AuthOperations): Router {
  const router = Router();
  const authenticate: RequestHandler = createAuthenticationMiddleware((token) => auth.authenticate(token));
  const ownerOnly: RequestHandler[] = [authenticate, requireOwner];
  const controllers = createPermissionControllers(service);

  router.post('/permission-templates', ...ownerOnly, controllers.createTemplate);
  router.get('/permission-templates', ...ownerOnly, controllers.listTemplates);
  router.get('/rbac-audit-logs', ...ownerOnly, controllers.listAuditLogs);
  router.get('/memberships', authenticate, controllers.listMembers);
  router.patch('/permission-templates/:templateId', ...ownerOnly, controllers.updateTemplate);
  router.delete('/permission-templates/:templateId', ...ownerOnly, controllers.deleteTemplate);
  router.patch('/memberships/:membershipId/permission-template', ...ownerOnly, controllers.assignTemplate);

  return router;
}
