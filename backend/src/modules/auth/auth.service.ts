import bcrypt from 'bcrypt';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import { HttpError } from '../../middleware/error-handler.js';
import type { LoginInput } from './auth.schemas.js';
import type { AuthMembershipContext, AuthRepository, LoginResult } from './auth.types.js';

const ACCESS_TOKEN_LIFETIME_SECONDS = 15 * 60;
const TOKEN_ISSUER = 'crm-api';
const TOKEN_AUDIENCE = 'crm-client';

interface AuthServiceDependencies {
  repository: AuthRepository;
  secret: string;
  comparePassword: (password: string, hash: string) => Promise<boolean>;
  signToken: (claims: { sub: string; membershipId: string }, secret: string) => string;
  verifyToken: (token: string, secret: string) => JwtPayload | string;
}

export type AuthService = ReturnType<typeof createAuthService>;

export function createAuthService(repository: AuthRepository, secret: string) {
  const dependencies: AuthServiceDependencies = {
    repository,
    secret,
    comparePassword: bcrypt.compare,
    signToken: (claims, secretKey) => jwt.sign(claims, secretKey, { expiresIn: ACCESS_TOKEN_LIFETIME_SECONDS, issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE }),
    verifyToken: (token, secretKey) => jwt.verify(token, secretKey, { issuer: TOKEN_ISSUER, audience: TOKEN_AUDIENCE }),
  };
  return {
    async login(input: LoginInput): Promise<LoginResult> {
      const user = await dependencies.repository.findUserByEmail(input.email);
      if (!user || !(await dependencies.comparePassword(input.password, user.passwordHash))) {
        throw new HttpError(401, 'Email or password is incorrect');
      }

      const memberships = await dependencies.repository.findActiveMembershipsForUser(user.id);
      let selected: AuthMembershipContext | undefined;
      if (input.organizationSlug) {
        selected = memberships.find((membership) => membership.organizationSlug === input.organizationSlug);
      } else if (memberships.length === 1) {
        selected = memberships[0];
      }
      if (!selected) {
        if (memberships.length === 0) throw new HttpError(403, 'No active organization membership');
        if (!input.organizationSlug && memberships.length > 1) throw new HttpError(400, 'organizationSlug is required for this account');
        throw new HttpError(403, 'No active membership for this organization');
      }

      const accessToken = dependencies.signToken({ sub: user.id, membershipId: selected.id }, dependencies.secret);
      return {
        accessToken,
        tokenType: 'Bearer',
        expiresIn: ACCESS_TOKEN_LIFETIME_SECONDS,
        user: { id: user.id, name: user.name, email: user.email },
        membership: {
          id: selected.id,
          userId: selected.userId,
          organizationId: selected.organizationId,
          membershipType: selected.membershipType,
          status: selected.status,
          permissionTemplateId: selected.permissionTemplateId,
        },
        organization: { id: selected.organizationId, name: selected.organizationName, slug: selected.organizationSlug },
      };
    },

    async authenticate(token: string): Promise<AuthMembershipContext> {
      let payload: JwtPayload | string;
      try {
        payload = dependencies.verifyToken(token, dependencies.secret);
      } catch {
        throw new HttpError(401, 'Invalid or expired access token');
      }
      if (typeof payload === 'string' || typeof payload.sub !== 'string' || typeof payload.membershipId !== 'string') {
        throw new HttpError(401, 'Invalid access token');
      }

      // Resolve all membership and organization fields from Mongo on each request.
      const context = await dependencies.repository.findActiveMembershipById(payload.sub, payload.membershipId);
      if (!context) throw new HttpError(403, 'Active organization membership required');
      return context;
    },
  };
}
