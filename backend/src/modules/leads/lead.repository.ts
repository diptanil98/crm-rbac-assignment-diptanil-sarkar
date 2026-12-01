import { Types } from 'mongoose';
import { Membership } from '../memberships/membership.model.js';
import { Lead } from './lead.model.js';
import type { CreateLeadInput, LeadExportInput, LeadListInput, LeadStatus, UpdateLeadInput } from './lead.schemas.js';

export interface LeadRecord {
  id: string;
  organizationId: string;
  assignedToMembershipId: string | null;
  name: string;
  email: string;
  phone: string;
  company: string;
  status: Exclude<LeadStatus, undefined>;
  createdAt: Date;
  updatedAt: Date;
}

export interface LeadScope {
  organizationId: string;
  assignedToMembershipId?: string;
}

export interface LeadRepository {
  list(scope: LeadScope, input: LeadListInput): Promise<{ items: LeadRecord[]; total: number }>;
  export(scope: LeadScope, input: LeadExportInput): Promise<LeadRecord[]>;
  findById(scope: LeadScope, leadId: string): Promise<LeadRecord | null>;
  create(organizationId: string, assignedToMembershipId: string, input: CreateLeadInput): Promise<LeadRecord>;
  update(scope: LeadScope, leadId: string, input: UpdateLeadInput): Promise<LeadRecord | null>;
  delete(scope: LeadScope, leadId: string): Promise<boolean>;
  assign(scope: LeadScope, leadId: string, assignedToMembershipId: string): Promise<'ASSIGNED' | 'LEAD_NOT_FOUND' | 'INVALID_ASSIGNEE'>;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function baseFilter(scope: LeadScope): Record<string, unknown> {
  const filter: Record<string, unknown> = { organizationId: new Types.ObjectId(scope.organizationId) };
  if (scope.assignedToMembershipId) filter.assignedToMembershipId = new Types.ObjectId(scope.assignedToMembershipId);
  return filter;
}

function searchFilter(search?: string): Record<string, unknown> | undefined {
  if (!search) return undefined;
  const expression = new RegExp(escapeRegex(search), 'i');
  return { $or: [{ name: expression }, { email: expression }, { phone: expression }, { company: expression }] };
}

function toLeadRecord(document: {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  assignedToMembershipId?: Types.ObjectId | null;
  name: string;
  email: string;
  phone: string;
  company: string;
  status: Exclude<LeadStatus, undefined>;
  createdAt: Date;
  updatedAt: Date;
}): LeadRecord {
  return {
    id: document._id.toString(),
    organizationId: document.organizationId.toString(),
    assignedToMembershipId: document.assignedToMembershipId?.toString() ?? null,
    name: document.name,
    email: document.email,
    phone: document.phone,
    company: document.company,
    status: document.status,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

function combinedFilter(scope: LeadScope, input: Pick<LeadListInput, 'search' | 'status'> | LeadExportInput) {
  return {
    ...baseFilter(scope),
    ...(input.status ? { status: input.status } : {}),
    ...(searchFilter(input.search) ?? {}),
  };
}

export const mongoLeadRepository: LeadRepository = {
  async list(scope, input) {
    const filter = combinedFilter(scope, input);
    const [documents, total] = await Promise.all([
      Lead.find(filter).sort({ createdAt: -1, _id: -1 }).skip((input.page - 1) * input.limit).limit(input.limit).lean(),
      Lead.countDocuments(filter),
    ]);
    return { items: documents.map((document) => toLeadRecord(document)), total };
  },

  async export(scope, input) {
    const documents = await Lead.find(combinedFilter(scope, input)).sort({ createdAt: -1, _id: -1 }).lean();
    return documents.map((document) => toLeadRecord(document));
  },

  async findById(scope, leadId) {
    if (!Types.ObjectId.isValid(leadId)) return null;
    const document = await Lead.findOne({ _id: new Types.ObjectId(leadId), ...baseFilter(scope) }).lean();
    return document ? toLeadRecord(document) : null;
  },

  async create(organizationId, assignedToMembershipId, input) {
    const document = await Lead.create({
      ...input,
      organizationId: new Types.ObjectId(organizationId),
      assignedToMembershipId: new Types.ObjectId(assignedToMembershipId),
    });
    return toLeadRecord(document);
  },

  async update(scope, leadId, input) {
    if (!Types.ObjectId.isValid(leadId)) return null;
    const document = await Lead.findOneAndUpdate(
      { _id: new Types.ObjectId(leadId), ...baseFilter(scope) },
      { $set: input },
      { new: true, runValidators: true },
    ).lean();
    return document ? toLeadRecord(document) : null;
  },

  async delete(scope, leadId) {
    if (!Types.ObjectId.isValid(leadId)) return false;
    const result = await Lead.deleteOne({ _id: new Types.ObjectId(leadId), ...baseFilter(scope) });
    return result.deletedCount === 1;
  },

  async assign(scope, leadId, assignedToMembershipId) {
    if (!Types.ObjectId.isValid(leadId) || !Types.ObjectId.isValid(assignedToMembershipId)) return 'INVALID_ASSIGNEE';
    const filter = { _id: new Types.ObjectId(leadId), ...baseFilter(scope) };
    const lead = await Lead.findOne(filter).select('_id').lean();
    if (!lead) return 'LEAD_NOT_FOUND';
    const assigneeId = new Types.ObjectId(assignedToMembershipId);
    const assignee = await Membership.exists({
      _id: assigneeId,
      organizationId: new Types.ObjectId(scope.organizationId),
      membershipType: 'MEMBER',
      status: 'ACTIVE',
    });
    if (!assignee) return 'INVALID_ASSIGNEE';
    const updated = await Lead.updateOne(filter, { $set: { assignedToMembershipId: assigneeId } });
    return updated.matchedCount === 1 ? 'ASSIGNED' : 'LEAD_NOT_FOUND';
  },
};
