import { HttpError } from '../../middleware/error-handler.js';
import type { AuthMembershipContext } from '../auth/auth.types.js';
import type { CreatePermissionTemplateInput, UpdatePermissionTemplateInput } from './permission-template.schemas.js';
import type { PermissionRepository } from './permission.repository.js';

export function createPermissionService(repository: PermissionRepository) {
  return {
    createTemplate(context: AuthMembershipContext, input: CreatePermissionTemplateInput) {
      return repository.createTemplate(context.organizationId, input);
    },

    listTemplates(context: AuthMembershipContext) {
      return repository.listTemplates(context.organizationId);
    },

    listMembers(context: AuthMembershipContext) {
      return repository.listMembers(context.organizationId);
    },

    async updateTemplate(context: AuthMembershipContext, templateId: string, input: UpdatePermissionTemplateInput) {
      const template = await repository.updateTemplate(context.organizationId, templateId, input);
      if (!template) throw new HttpError(404, 'Permission template not found in this organization');
      return template;
    },

    async deleteTemplate(context: AuthMembershipContext, templateId: string): Promise<void> {
      const result = await repository.deleteTemplate(context.organizationId, templateId);
      if (result === 'NOT_FOUND') throw new HttpError(404, 'Permission template not found in this organization');
      if (result === 'IN_USE') throw new HttpError(409, 'Reassign all members before deleting this permission template');
    },

    async assignTemplate(context: AuthMembershipContext, membershipId: string, templateId: string): Promise<void> {
      const result = await repository.assignTemplate(context.organizationId, membershipId, templateId);
      if (result === 'MEMBERSHIP_NOT_FOUND') throw new HttpError(404, 'Member not found in this organization');
      if (result === 'TEMPLATE_NOT_FOUND') throw new HttpError(404, 'Permission template not found in this organization');
    },

    loadPermissions(context: AuthMembershipContext) {
      if (!context.permissionTemplateId) return Promise.resolve(null);
      // The current template document is fetched for each protected operation; no permission data lives in the token.
      return repository.loadPermissions(context.organizationId, context.permissionTemplateId);
    },
  };
}

export type PermissionService = ReturnType<typeof createPermissionService>;
