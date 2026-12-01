import { Types } from 'mongoose';
import { Membership } from '../modules/memberships/membership.model.js';
import { Organization } from '../modules/organizations/organization.model.js';
import { PermissionTemplate } from '../modules/permissions/permission-template.model.js';
import { Lead } from '../modules/leads/lead.model.js';
import { User } from '../modules/users/user.model.js';
import { HttpError } from '../middleware/error-handler.js';

/** Create member links only after checking every referenced record in the target tenant. */
export async function createMemberMembership(input: {
  userId: Types.ObjectId;
  organizationId: Types.ObjectId;
  permissionTemplateId: Types.ObjectId;
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
}) {
  const [organization, user] = await Promise.all([
    Organization.exists({ _id: input.organizationId }),
    User.exists({ _id: input.userId }),
  ]);
  if (!organization || !user) throw new HttpError(400, 'Organization or user does not exist');
  await assertTemplateBelongsToOrganization(input.permissionTemplateId, input.organizationId);
  return Membership.create({ ...input, membershipType: 'MEMBER' });
}

/** Assignment updates are scoped by organization and accept only active tenant memberships. */
export async function assignLeadToMembership(input: {
  leadId: Types.ObjectId;
  organizationId: Types.ObjectId;
  membershipId: Types.ObjectId;
}) {
  await assertMembershipBelongsToOrganization(input.membershipId, input.organizationId);
  const lead = await Lead.findOneAndUpdate(
    { _id: input.leadId, organizationId: input.organizationId },
    { assignedToMembershipId: input.membershipId },
    { new: true, runValidators: true },
  );
  if (!lead) throw new HttpError(404, 'Lead not found in this organization');
  return lead;
}

/** Check referenced records against the caller's tenant before creating or changing links. */
export async function assertTemplateBelongsToOrganization(
  permissionTemplateId: Types.ObjectId,
  organizationId: Types.ObjectId,
): Promise<void> {
  const template = await PermissionTemplate.exists({ _id: permissionTemplateId, organizationId });
  if (!template) throw new HttpError(400, 'Permission template does not belong to this organization');
}

export async function assertMembershipBelongsToOrganization(
  membershipId: Types.ObjectId,
  organizationId: Types.ObjectId,
): Promise<void> {
  const membership = await Membership.exists({ _id: membershipId, organizationId, status: 'ACTIVE' });
  if (!membership) throw new HttpError(400, 'Membership does not belong to this organization or is inactive');
}
