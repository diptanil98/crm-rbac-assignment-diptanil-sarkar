import { HttpError } from '../../middleware/error-handler.js';
import type { AuthMembershipContext } from '../auth/auth.types.js';
import type { CreatePermissionTemplateInput, PermissionConfiguration, UpdatePermissionTemplateInput } from './permission-template.schemas.js';
import type { PermissionRepository } from './permission.repository.js';

function summarizePermissions(permissions: PermissionConfiguration): string {
  const keys = (['view', 'create', 'edit', 'delete', 'assign', 'export'] as const).filter((key) => permissions.leads[key]);
  return `visibility: ${permissions.leads.visibility}, actions: ${keys.length ? keys.join(', ') : 'none'}`;
}

export function createPermissionService(repository: PermissionRepository) {
  return {
    async createTemplate(context: AuthMembershipContext, input: CreatePermissionTemplateInput) {
      const created = await repository.createTemplate(context.organizationId, input);
      await repository.recordAuditLog({
        organizationId: context.organizationId,
        actorMembershipId: context.id,
        actorName: context.user.name,
        actorEmail: context.user.email,
        action: 'TEMPLATE_CREATED',
        targetType: 'TEMPLATE',
        targetId: created.id,
        targetName: created.name,
        summary: `Created template “${created.name}” (${summarizePermissions(created.permissions)})`,
      });
      return created;
    },

    listTemplates(context: AuthMembershipContext) {
      return repository.listTemplates(context.organizationId);
    },

    listMembers(context: AuthMembershipContext) {
      return repository.listMembers(context.organizationId);
    },

    listAuditLogs(context: AuthMembershipContext) {
      return repository.listAuditLogs(context.organizationId);
    },

    async updateTemplate(context: AuthMembershipContext, templateId: string, input: UpdatePermissionTemplateInput) {
      const template = await repository.updateTemplate(context.organizationId, templateId, input);
      if (!template) throw new HttpError(404, 'Permission template not found in this organization');
      await repository.recordAuditLog({
        organizationId: context.organizationId,
        actorMembershipId: context.id,
        actorName: context.user.name,
        actorEmail: context.user.email,
        action: 'TEMPLATE_UPDATED',
        targetType: 'TEMPLATE',
        targetId: template.id,
        targetName: template.name,
        summary: `Updated template “${template.name}” (${summarizePermissions(template.permissions)})`,
      });
      return template;
    },

    async deleteTemplate(context: AuthMembershipContext, templateId: string): Promise<void> {
      const templateName = (await repository.findTemplateName?.(context.organizationId, templateId)) ?? templateId;
      const result = await repository.deleteTemplate(context.organizationId, templateId);
      if (result === 'NOT_FOUND') throw new HttpError(404, 'Permission template not found in this organization');
      if (result === 'IN_USE') throw new HttpError(409, 'Reassign all members before deleting this permission template');
      await repository.recordAuditLog({
        organizationId: context.organizationId,
        actorMembershipId: context.id,
        actorName: context.user.name,
        actorEmail: context.user.email,
        action: 'TEMPLATE_DELETED',
        targetType: 'TEMPLATE',
        targetId: templateId,
        targetName: templateName,
        summary: `Deleted template “${templateName}”`,
      });
    },

    async assignTemplate(context: AuthMembershipContext, membershipId: string, templateId: string): Promise<void> {
      const result = await repository.assignTemplate(context.organizationId, membershipId, templateId);
      if (result === 'MEMBERSHIP_NOT_FOUND') throw new HttpError(404, 'Member not found in this organization');
      if (result === 'TEMPLATE_NOT_FOUND') throw new HttpError(404, 'Permission template not found in this organization');
      const [memberName, templateName] = await Promise.all([
        repository.findMemberName?.(context.organizationId, membershipId),
        repository.findTemplateName?.(context.organizationId, templateId),
      ]);
      const targetName = memberName ?? membershipId;
      await repository.recordAuditLog({
        organizationId: context.organizationId,
        actorMembershipId: context.id,
        actorName: context.user.name,
        actorEmail: context.user.email,
        action: 'TEMPLATE_ASSIGNED',
        targetType: 'MEMBERSHIP',
        targetId: membershipId,
        targetName,
        summary: `Assigned “${templateName ?? templateId}” to ${targetName}`,
      });
    },

    loadPermissions(context: AuthMembershipContext) {
      if (!context.permissionTemplateId) return Promise.resolve(null);
      // The current template document is fetched for each protected operation; no permission data lives in the token.
      return repository.loadPermissions(context.organizationId, context.permissionTemplateId);
    },
  };
}

export type PermissionService = ReturnType<typeof createPermissionService>;
