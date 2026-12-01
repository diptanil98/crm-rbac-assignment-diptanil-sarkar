import type { Request, RequestHandler, Response } from 'express';
import { HttpError } from '../../middleware/error-handler.js';
import type { AuthMembershipContext } from '../auth/auth.types.js';
import type { PermissionConfiguration } from '../permissions/permission-template.schemas.js';
import { assignLeadSchema, createLeadSchema, exportLeadsSchema, leadIdSchema, listLeadsSchema, updateLeadSchema } from './lead.schemas.js';
import type { LeadService, LeadVisibility } from './lead.service.js';

function context(request: Request): AuthMembershipContext {
  if (!request.authContext) throw new HttpError(401, 'Authentication required');
  return request.authContext;
}

function visibility(request: Request): LeadVisibility {
  const currentContext = context(request);
  if (currentContext.membershipType === 'OWNER') return 'ALL';
  const currentPermissions: PermissionConfiguration | undefined = request.currentPermissions;
  if (!currentPermissions) throw new HttpError(403, 'Current lead permissions are unavailable');
  return currentPermissions.leads.visibility;
}

function controller(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next) => {
    void handler(request, response).catch(next);
  };
}

function csvField(value: string): string {
  const safeValue = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function leadsToCsv(leads: Awaited<ReturnType<LeadService['export']>>): string {
  const header = ['id', 'name', 'email', 'phone', 'company', 'status', 'assignedToMembershipId', 'createdAt', 'updatedAt'];
  const rows = leads.map((lead) => [
    lead.id,
    lead.name,
    lead.email,
    lead.phone,
    lead.company,
    lead.status,
    lead.assignedToMembershipId ?? '',
    lead.createdAt.toISOString(),
    lead.updatedAt.toISOString(),
  ]);
  return [header, ...rows].map((row) => row.map((field) => csvField(String(field))).join(',')).join('\r\n');
}

export function createLeadControllers(service: LeadService) {
  return {
    list: controller(async (request, response) => {
      const input = listLeadsSchema.parse(request.query);
      const result = await service.list(context(request), visibility(request), input);
      response.status(200).json({
        success: true,
        data: result.items,
        pagination: { page: input.page, limit: input.limit, total: result.total, pages: Math.ceil(result.total / input.limit) },
      });
    }),

    get: controller(async (request, response) => {
      const id = leadIdSchema.parse(request.params.id);
      const result = await service.get(context(request), visibility(request), id);
      response.status(200).json({ success: true, data: result });
    }),

    activities: controller(async (request, response) => {
      const id = leadIdSchema.parse(request.params.id);
      const result = await service.listActivities(context(request), visibility(request), id);
      response.status(200).json({ success: true, data: result });
    }),

    create: controller(async (request, response) => {
      const input = createLeadSchema.parse(request.body);
      const result = await service.create(context(request), input);
      response.status(201).json({ success: true, data: result });
    }),

    update: controller(async (request, response) => {
      const id = leadIdSchema.parse(request.params.id);
      const input = updateLeadSchema.parse(request.body);
      const result = await service.update(context(request), visibility(request), id, input);
      response.status(200).json({ success: true, data: result });
    }),

    delete: controller(async (request, response) => {
      const id = leadIdSchema.parse(request.params.id);
      await service.delete(context(request), visibility(request), id);
      response.status(200).json({ success: true, data: { deleted: true } });
    }),

    assign: controller(async (request, response) => {
      const id = leadIdSchema.parse(request.params.id);
      const input = assignLeadSchema.parse(request.body);
      await service.assign(context(request), visibility(request), id, input.assignedToMembershipId);
      response.status(200).json({ success: true, data: { assigned: true } });
    }),

    export: controller(async (request, response) => {
      const input = exportLeadsSchema.parse(request.query);
      const result = await service.export(context(request), visibility(request), input);
      response
        .status(200)
        .set({
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="leads.csv"',
          'cache-control': 'no-store',
        })
        .send(leadsToCsv(result));
    }),
  };
}
