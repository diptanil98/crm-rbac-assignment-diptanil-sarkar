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

    create(context: AuthMembershipContext, input: CreateLeadInput) {
      // New records start assigned to their creator; organization and assignee are never accepted from the body.
      return repository.create(context.organizationId, context.id, input);
    },

    async update(context: AuthMembershipContext, visibility: LeadVisibility, leadId: string, input: UpdateLeadInput) {
      const lead = await repository.update(scopeFor(context, visibility), leadId, input);
      if (!lead) throw new HttpError(404, 'Lead not found');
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
    },
  };
}

export type LeadService = ReturnType<typeof createLeadService>;
