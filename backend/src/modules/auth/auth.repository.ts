import { Types } from 'mongoose';
import { Membership } from '../memberships/membership.model.js';
import { Organization } from '../organizations/organization.model.js';
import { User } from '../users/user.model.js';
import type { AuthMembershipContext, AuthRepository } from './auth.types.js';

function toAuthContext(
  membership: {
    _id: Types.ObjectId;
    userId: Types.ObjectId;
    organizationId: Types.ObjectId;
    membershipType: 'OWNER' | 'MEMBER';
    status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
    permissionTemplateId?: Types.ObjectId | null;
  },
  user: { _id: Types.ObjectId; name: string; email: string },
  organization: { _id: Types.ObjectId; name: string; slug: string },
): AuthMembershipContext {
  return {
    id: membership._id.toString(),
    userId: user._id.toString(),
    organizationId: organization._id.toString(),
    organizationName: organization.name,
    organizationSlug: organization.slug,
    membershipType: membership.membershipType,
    status: membership.status,
    permissionTemplateId: membership.permissionTemplateId?.toString() ?? null,
    user: { id: user._id.toString(), name: user.name, email: user.email },
  };
}

export const mongoAuthRepository: AuthRepository = {
  async findUserByEmail(email) {
    const user = await User.findOne({ email }).select('+passwordHash').lean();
    if (!user) return null;
    return { id: user._id.toString(), name: user.name, email: user.email, passwordHash: user.passwordHash };
  },

  async findActiveMembershipsForUser(userId) {
    if (!Types.ObjectId.isValid(userId)) return [];
    const userObjectId = new Types.ObjectId(userId);
    const [user, memberships] = await Promise.all([
      User.findById(userObjectId).lean(),
      Membership.find({ userId: userObjectId, status: 'ACTIVE' }).lean(),
    ]);
    if (!user || memberships.length === 0) return [];

    const organizations = await Organization.find({ _id: { $in: memberships.map((membership) => membership.organizationId) } }).lean();
    const organizationsById = new Map(organizations.map((organization) => [organization._id.toString(), organization]));
    return memberships.flatMap((membership) => {
      const organization = organizationsById.get(membership.organizationId.toString());
      return organization ? [toAuthContext(membership, user, organization)] : [];
    });
  },

  async findActiveMembershipById(userId, membershipId) {
    if (!Types.ObjectId.isValid(userId) || !Types.ObjectId.isValid(membershipId)) return null;
    const userObjectId = new Types.ObjectId(userId);
    const membershipObjectId = new Types.ObjectId(membershipId);
    const [user, membership] = await Promise.all([
      User.findById(userObjectId).lean(),
      Membership.findOne({ _id: membershipObjectId, userId: userObjectId, status: 'ACTIVE' }).lean(),
    ]);
    if (!user || !membership) return null;
    const organization = await Organization.findById(membership.organizationId).lean();
    return organization ? toAuthContext(membership, user, organization) : null;
  },
};
