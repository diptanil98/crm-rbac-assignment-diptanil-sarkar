import type { Request, RequestHandler, Response } from 'express';
import { HttpError } from '../../middleware/error-handler.js';
import type { AuthMembershipContext } from '../auth/auth.types.js';
import { assignPermissionTemplateSchema, createPermissionTemplateSchema, permissionTemplateIdSchema, updatePermissionTemplateSchema } from './permission-template.schemas.js';
import type { PermissionService } from './permission.service.js';

function membershipContext(request: Request): AuthMembershipContext {
  if (!request.authContext) throw new HttpError(401, 'Authentication required');
  return request.authContext;
}

function controller(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next) => {
    void handler(request, response).catch(next);
  };
}

export function createPermissionControllers(service: PermissionService) {
  return {
    createTemplate: controller(async (request, response) => {
      const input = createPermissionTemplateSchema.parse(request.body);
      const result = await service.createTemplate(membershipContext(request), input);
      response.status(201).json({ success: true, data: result });
    }),

    listTemplates: controller(async (request, response) => {
      const result = await service.listTemplates(membershipContext(request));
      response.status(200).json({ success: true, data: result });
    }),

    listMembers: controller(async (request, response) => {
      const result = await service.listMembers(membershipContext(request));
      response.status(200).json({ success: true, data: result });
    }),

    listAuditLogs: controller(async (request, response) => {
      const result = await service.listAuditLogs(membershipContext(request));
      response.status(200).json({ success: true, data: result });
    }),

    updateTemplate: controller(async (request, response) => {
      const templateId = permissionTemplateIdSchema.parse(request.params.templateId);
      const input = updatePermissionTemplateSchema.parse(request.body);
      const result = await service.updateTemplate(membershipContext(request), templateId, input);
      response.status(200).json({ success: true, data: result });
    }),

    deleteTemplate: controller(async (request, response) => {
      const templateId = permissionTemplateIdSchema.parse(request.params.templateId);
      await service.deleteTemplate(membershipContext(request), templateId);
      response.status(200).json({ success: true, data: { deleted: true } });
    }),

    assignTemplate: controller(async (request, response) => {
      const membershipId = permissionTemplateIdSchema.parse(request.params.membershipId);
      const { permissionTemplateId } = assignPermissionTemplateSchema.parse(request.body);
      await service.assignTemplate(membershipContext(request), membershipId, permissionTemplateId);
      response.status(200).json({ success: true, data: { assigned: true } });
    }),
  };
}
