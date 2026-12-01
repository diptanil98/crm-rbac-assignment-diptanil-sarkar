export type MembershipType = 'OWNER' | 'MEMBER';
export type MembershipStatus = 'ACTIVE' | 'INVITED' | 'SUSPENDED';
export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CONVERTED' | 'LOST';
export type LeadVisibility = 'ASSIGNED' | 'ALL';

export interface PermissionConfiguration {
  leads: {
    view: boolean;
    create: boolean;
    edit: boolean;
    delete: boolean;
    assign: boolean;
    export: boolean;
    visibility: LeadVisibility;
  };
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
}

export interface MembershipSummary {
  id: string;
  userId: string;
  organizationId: string;
  membershipType: MembershipType;
  status: MembershipStatus;
  permissionTemplateId: string | null;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
}

export interface SessionUser {
  user: UserSummary;
  membership: MembershipSummary;
  organization: OrganizationSummary;
  permissions: PermissionConfiguration | null;
}

export interface LoginData {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: UserSummary;
  membership: MembershipSummary;
  organization: OrganizationSummary;
}

export interface Lead {
  id: string;
  organizationId: string;
  assignedToMembershipId: string | null;
  name: string;
  email: string;
  phone: string;
  company: string;
  status: LeadStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PageResult<T> {
  success: true;
  data: T;
  pagination?: { page: number; limit: number; total: number; pages: number };
}

export interface PermissionTemplate {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  permissions: PermissionConfiguration;
  createdAt?: string;
  updatedAt?: string;
}

export interface TeamMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  status: MembershipStatus;
  permissionTemplateId: string | null;
  permissionTemplateName: string | null;
  permissions?: PermissionConfiguration | null;
  createdAt: string;
}

export interface RbacAuditLog {
  id: string;
  action: 'TEMPLATE_CREATED' | 'TEMPLATE_UPDATED' | 'TEMPLATE_DELETED' | 'TEMPLATE_ASSIGNED';
  targetType: 'TEMPLATE' | 'MEMBERSHIP';
  targetId: string;
  targetName: string;
  actorName: string;
  actorEmail: string;
  summary: string;
  createdAt: string;
}

export interface LeadActivity {
  id: string;
  leadId: string;
  actorMembershipId: string;
  actorName: string;
  actorEmail: string;
  action: 'CREATED' | 'UPDATED' | 'STATUS_CHANGED' | 'ASSIGNED';
  summary: string;
  createdAt: string;
}
