import type { RequestHandler } from 'express';
import { HttpError } from '../../middleware/error-handler.js';
import type { AuthMembershipContext } from '../auth/auth.types.js';
import type { PermissionConfiguration } from './permission-template.schemas.js';
import { mongoPermissionRepository } from './permission.repository.js';
import { createPermissionService } from './permission.service.js';

export type PermissionKey =
  | 'leads.view'
  | 'leads.create'
  | 'leads.edit'
  | 'leads.delete'
  | 'leads.assign'
  | 'leads.export';

export type PermissionLoader = (context: AuthMembershipContext) => Promise<PermissionConfiguration | null>;

function granted(configuration: PermissionConfiguration, permission: PermissionKey): boolean {
  const permissionName = permission.slice('leads.'.length) as Exclude<keyof PermissionConfiguration['leads'], 'visibility'>;
  return configuration.leads[permissionName];
}

export function createRequirePermission(loadCurrentPermissions: PermissionLoader) {
  return (permission: PermissionKey): RequestHandler => async (request, _response, next) => {
    const context = request.authContext;
    if (!context) {
      next(new HttpError(401, 'Authentication required'));
      return;
    }
    // Owners have dedicated system-level administrative access without a member template.
    if (context.membershipType === 'OWNER') {
      next();
      return;
    }
    try {
      const currentPermissions = await loadCurrentPermissions(context);
      if (!currentPermissions || !granted(currentPermissions, permission)) {
        next(new HttpError(403, `Permission required: ${permission}`));
        return;
      }
      // Request-scoped authorization data supports record visibility decisions without token snapshots.
      request.currentPermissions = currentPermissions;
      next();
    } catch (error) {
      next(error);
    }
  };
}

const permissionService = createPermissionService(mongoPermissionRepository);

/** Production middleware; every invocation resolves the current template from MongoDB. */
export const requirePermission = createRequirePermission((context) => permissionService.loadPermissions(context));
