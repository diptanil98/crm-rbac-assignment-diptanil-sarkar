import { Router } from 'express';
import { createAuthenticationMiddleware } from '../auth/auth.middleware.js';
import type { AuthOperations } from '../auth/auth.routes.js';
import { createRequirePermission, type PermissionLoader } from '../permissions/permission.middleware.js';
import { createLeadControllers } from './lead.controller.js';
import type { LeadService } from './lead.service.js';

export function createLeadRouter(service: LeadService, auth: AuthOperations, loadPermissions: PermissionLoader): Router {
  const router = Router();
  const authenticate = createAuthenticationMiddleware((token) => auth.authenticate(token));
  const requirePermission = createRequirePermission(loadPermissions);
  const controllers = createLeadControllers(service);

  router.get('/export', authenticate, requirePermission('leads.export'), controllers.export);
  router.get('/', authenticate, requirePermission('leads.view'), controllers.list);
  router.get('/:id/activities', authenticate, requirePermission('leads.view'), controllers.activities);
  router.get('/:id', authenticate, requirePermission('leads.view'), controllers.get);
  router.post('/', authenticate, requirePermission('leads.create'), controllers.create);
  router.patch('/:id/assign', authenticate, requirePermission('leads.assign'), controllers.assign);
  router.patch('/:id', authenticate, requirePermission('leads.edit'), controllers.update);
  router.delete('/:id', authenticate, requirePermission('leads.delete'), controllers.delete);

  return router;
}
