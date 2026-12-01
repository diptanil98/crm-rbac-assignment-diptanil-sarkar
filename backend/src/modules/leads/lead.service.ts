import { HttpError } from '../../middleware/error-handler.js';
import type { AuthMembershipContext } from '../auth/auth.types.js';
import type { LeadRepository, LeadScope } from './lead.repository.js';
import type { CreateLeadInput, LeadExportInput, LeadListInput, UpdateLeadInput } from './lead.schemas.js';

export type LeadVisibility = 'ASSIGNED' | 'ALL';

function scopeFor(context: AuthMembershipContext, visibility: LeadVisibility): LeadScope {
  return {
    organizationId: context.organizationId,
    ...(context.membershipType === 'MEMBER' && visibility === 'ASSIGNED'
      ? { assignedToMembershipId: context.id }
      : {}),
  };
}

export function createLeadService(repository: LeadRepository) {
  return {
    list(context: AuthMembershipContext, visibility: LeadVisibility, input: LeadListInput) {
      return repository.list(scopeFor(context, visibility), input);
    },

    export(context: AuthMembershipContext, visibility: LeadVisibility, input: LeadExportInput) {
      return repository.export(scopeFor(context, visibility), input);
    },

    async get(context: AuthMembershipContext, visibility: LeadVisibility, leadId: string) {
      const lead = await repository.findById(scopeFor(context, visibility), leadId);
      if (!lead) throw new HttpError(404, 'Lead not found');
      return lead;
    },

    async listActivities(context: AuthMembershipContext, visibility: LeadVisibility, leadId: string) {
      const activities = await repository.listActivities(scopeFor(context, visibility), leadId);
      if (!activities) throw new HttpError(404, 'Lead not found');
      return activities;
    },

    async create(context: AuthMembershipContext, input: CreateLeadInput) {
      // New records start assigned to their creator; organization and assignee are never accepted from the body.
      const lead = await repository.create(context.organizationId, context.id, input);
      await repository.recordActivity({
        organizationId: context.organizationId,
        leadId: lead.id,
        actorMembershipId: context.id,
        actorName: context.user.name,
        actorEmail: context.user.email,
        action: 'CREATED',
        summary: `Created lead (${lead.status})`,
      });
      return lead;
    },

    async update(context: AuthMembershipContext, visibility: LeadVisibility, leadId: string, input: UpdateLeadInput) {
      const scope = scopeFor(context, visibility);
      const previous = await repository.findById(scope, leadId);
      if (!previous) throw new HttpError(404, 'Lead not found');
      const lead = await repository.update(scope, leadId, input);
      if (!lead) throw new HttpError(404, 'Lead not found');

      if (input.status && input.status !== previous.status) {
        await repository.recordActivity({
          organizationId: context.organizationId,
          leadId: lead.id,
          actorMembershipId: context.id,
          actorName: context.user.name,
          actorEmail: context.user.email,
          action: 'STATUS_CHANGED',
          summary: `Changed status from ${previous.status} to ${lead.status}`,
        });
      }

      const detailFields = (['name', 'email', 'phone', 'company'] as const).filter(
        (field) => input[field] !== undefined && input[field] !== previous[field],
      );
      if (detailFields.length > 0) {
        await repository.recordActivity({
          organizationId: context.organizationId,
          leadId: lead.id,
          actorMembershipId: context.id,
          actorName: context.user.name,
          actorEmail: context.user.email,
          action: 'UPDATED',
          summary: `Updated ${detailFields.join(', ')}`,
        });
      }

      return lead;
    },

    async delete(context: AuthMembershipContext, visibility: LeadVisibility, leadId: string) {
      const deleted = await repository.delete(scopeFor(context, visibility), leadId);
      if (!deleted) throw new HttpError(404, 'Lead not found');
    },

    async assign(context: AuthMembershipContext, visibility: LeadVisibility, leadId: string, membershipId: string) {
      const result = await repository.assign(scopeFor(context, visibility), leadId, membershipId);
      if (result === 'LEAD_NOT_FOUND') throw new HttpError(404, 'Lead not found');
      if (result === 'INVALID_ASSIGNEE') throw new HttpError(400, 'Assignee must be an active member of this organization');
      const assigneeName = (await repository.findMemberName?.(context.organizationId, membershipId)) ?? membershipId;
      await repository.recordActivity({
        organizationId: context.organizationId,
        leadId,
        actorMembershipId: context.id,
        actorName: context.user.name,
        actorEmail: context.user.email,
        action: 'ASSIGNED',
        summary: `Assigned lead to ${assigneeName}`,
      });
    },
  };
}

export type LeadService = ReturnType<typeof createLeadService>;
