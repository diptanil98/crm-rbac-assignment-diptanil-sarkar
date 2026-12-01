import { Types } from 'mongoose';
import { Membership } from '../memberships/membership.model.js';
import { User } from '../users/user.model.js';
import { PermissionTemplate } from './permission-template.model.js';
import type { CreatePermissionTemplateInput, PermissionConfiguration, UpdatePermissionTemplateInput } from './permission-template.schemas.js';

export type DeleteTemplateResult = 'DELETED' | 'IN_USE' | 'NOT_FOUND';
export type AssignTemplateResult = 'ASSIGNED' | 'MEMBERSHIP_NOT_FOUND' | 'TEMPLATE_NOT_FOUND';

export interface PermissionTemplateRecord {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  permissions: PermissionConfiguration;
  createdAt: Date;
  updatedAt: Date;
}

function toTemplateRecord(document: {
  _id: Types.ObjectId;
  organizationId: Types.ObjectId;
  name: string;
  description?: string;
  permissions?: { leads?: PermissionConfiguration['leads'] | null } | null;
  createdAt: Date;
  updatedAt: Date;
}): PermissionTemplateRecord {
  if (!document.permissions?.leads) throw new Error('Stored permission template has no valid permissions');
  return {
    id: document._id.toString(),
    organizationId: document.organizationId.toString(),
    name: document.name,
    description: document.description ?? '',
    permissions: { leads: document.permissions.leads },
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
  };
}

export interface PermissionRepository {
  createTemplate(organizationId: string, input: CreatePermissionTemplateInput): Promise<unknown>;
  listTemplates(organizationId: string): Promise<unknown[]>;
  listMembers(organizationId: string): Promise<unknown[]>;
  updateTemplate(organizationId: string, templateId: string, input: UpdatePermissionTemplateInput): Promise<unknown | null>;
  deleteTemplate(organizationId: string, templateId: string): Promise<DeleteTemplateResult>;
  assignTemplate(organizationId: string, membershipId: string, templateId: string): Promise<AssignTemplateResult>;
  loadPermissions(organizationId: string, templateId: string): Promise<PermissionConfiguration | null>;
}

export const mongoPermissionRepository: PermissionRepository = {
  async createTemplate(organizationId, input) {
    const document = await PermissionTemplate.create({ ...input, organizationId: new Types.ObjectId(organizationId) });
    return toTemplateRecord(document.toObject());
  },

  async listTemplates(organizationId) {
    const documents = await PermissionTemplate.find({ organizationId: new Types.ObjectId(organizationId) }).sort({ name: 1 }).lean();
    return documents.map((document) => toTemplateRecord(document));
  },

  async listMembers(organizationId) {
    const organizationObjectId = new Types.ObjectId(organizationId);
    const memberships = await Membership.find({ organizationId: organizationObjectId, membershipType: 'MEMBER' }).sort({ createdAt: 1 }).lean();
    if (memberships.length === 0) return [];
    const userIds = memberships.map((membership) => membership.userId);
    const templateIds = memberships.flatMap((membership) => membership.permissionTemplateId ? [membership.permissionTemplateId] : []);
    const [users, templates] = await Promise.all([
      User.find({ _id: { $in: userIds } }).select('name email').lean(),
      PermissionTemplate.find({ _id: { $in: templateIds }, organizationId: organizationObjectId }).select('name').lean(),
    ]);
    const usersById = new Map(users.map((user) => [user._id.toString(), user]));
    const templatesById = new Map(templates.map((template) => [template._id.toString(), template]));
    return memberships.flatMap((membership) => {
      const user = usersById.get(membership.userId.toString());
      if (!user) return [];
      const template = membership.permissionTemplateId ? templatesById.get(membership.permissionTemplateId.toString()) : undefined;
      return [{
        id: membership._id.toString(),
        userId: user._id.toString(),
        name: user.name,
        email: user.email,
        status: membership.status,
        permissionTemplateId: template?._id.toString() ?? null,
        permissionTemplateName: template?.name ?? null,
        createdAt: membership.createdAt,
      }];
    });
  },

  async updateTemplate(organizationId, templateId, input) {
    const document = await PermissionTemplate.findOneAndUpdate(
      { _id: new Types.ObjectId(templateId), organizationId: new Types.ObjectId(organizationId) },
      { $set: input },
      { new: true, runValidators: true },
    ).lean();
    return document ? toTemplateRecord(document) : null;
  },

  async deleteTemplate(organizationId, templateId) {
    const organizationObjectId = new Types.ObjectId(organizationId);
    const templateObjectId = new Types.ObjectId(templateId);
    const template = await PermissionTemplate.exists({ _id: templateObjectId, organizationId: organizationObjectId });
    if (!template) return 'NOT_FOUND';
    const assignedCount = await Membership.countDocuments({
      organizationId: organizationObjectId,
      permissionTemplateId: templateObjectId,
    });
    if (assignedCount > 0) return 'IN_USE';
    const deleted = await PermissionTemplate.deleteOne({ _id: templateObjectId, organizationId: organizationObjectId });
    return deleted.deletedCount === 1 ? 'DELETED' : 'NOT_FOUND';
  },

  async assignTemplate(organizationId, membershipId, templateId) {
    const organizationObjectId = new Types.ObjectId(organizationId);
    const membershipObjectId = new Types.ObjectId(membershipId);
    const templateObjectId = new Types.ObjectId(templateId);
    const membership = await Membership.findOne({
      _id: membershipObjectId,
      organizationId: organizationObjectId,
      membershipType: 'MEMBER',
    }).select('_id');
    if (!membership) return 'MEMBERSHIP_NOT_FOUND';
    const template = await PermissionTemplate.exists({ _id: templateObjectId, organizationId: organizationObjectId });
    if (!template) return 'TEMPLATE_NOT_FOUND';
    await Membership.updateOne(
      { _id: membershipObjectId, organizationId: organizationObjectId, membershipType: 'MEMBER' },
      { $set: { permissionTemplateId: templateObjectId } },
    );
    return 'ASSIGNED';
  },

  async loadPermissions(organizationId, templateId) {
    if (!Types.ObjectId.isValid(organizationId) || !Types.ObjectId.isValid(templateId)) return null;
    const template = await PermissionTemplate.findOne({
      _id: new Types.ObjectId(templateId),
      organizationId: new Types.ObjectId(organizationId),
    }).select('permissions').lean();
    if (!template) return null;
    return template.permissions as PermissionConfiguration;
  },
};
