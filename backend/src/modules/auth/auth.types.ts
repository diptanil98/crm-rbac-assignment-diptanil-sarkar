import type { Types } from 'mongoose';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface AuthMembershipContext {
  id: string;
  userId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  membershipType: 'OWNER' | 'MEMBER';
  status: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
  permissionTemplateId: string | null;
  user: AuthUser;
}

export interface RequestAuthContext extends AuthMembershipContext {
  userObjectId: Types.ObjectId;
  organizationObjectId: Types.ObjectId;
  membershipObjectId: Types.ObjectId;
}

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: AuthUser;
  membership: Omit<AuthMembershipContext, 'user' | 'organizationName' | 'organizationSlug'>;
  organization: { id: string; name: string; slug: string };
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<{ id: string; name: string; email: string; passwordHash: string } | null>;
  findActiveMembershipsForUser(userId: string): Promise<AuthMembershipContext[]>;
  findActiveMembershipById(userId: string, membershipId: string): Promise<AuthMembershipContext | null>;
}
