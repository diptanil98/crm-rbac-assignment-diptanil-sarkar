import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import { after, before, test } from 'node:test';
import bcrypt from 'bcrypt';
import express from 'express';
import jwt from 'jsonwebtoken';
import { errorHandler } from '../middleware/error-handler.js';
import { createAuthenticationMiddleware, requireOwner } from '../modules/auth/auth.middleware.js';
import { createAuthRouter } from '../modules/auth/auth.routes.js';
import { createAuthService } from '../modules/auth/auth.service.js';
import type { AuthMembershipContext, AuthRepository } from '../modules/auth/auth.types.js';

const secret = 'test-secret-that-is-at-least-32-characters-long';
const userA = '507f1f77bcf86cd799439011';
const userB = '507f1f77bcf86cd799439012';
const membershipA = '507f1f77bcf86cd799439013';
const membershipB = '507f1f77bcf86cd799439014';
const orgA = '507f1f77bcf86cd799439015';
const orgB = '507f1f77bcf86cd799439016';
const password = 'Unit-Test-Password-2026!';
let passwordHash = '';
let memberships: AuthMembershipContext[] = [];
let server: Server;
let baseUrl = '';

const users = [
  { id: userA, name: 'Alice Owner', email: 'alice@abc.example.com', passwordHash: '' },
  { id: userB, name: 'Bob Member', email: 'bob@xyz.example.com', passwordHash: '' },
];

function makeMembership(input: {
  id: string;
  userId: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  membershipType: 'OWNER' | 'MEMBER';
  user: { id: string; name: string; email: string };
}): AuthMembershipContext {
  return {
    ...input,
    status: 'ACTIVE',
    permissionTemplateId: input.membershipType === 'MEMBER' ? membershipB : null,
  };
}

const repository: AuthRepository = {
  async findUserByEmail(email) {
    const user = users.find((candidate) => candidate.email === email);
    return user ? { ...user } : null;
  },
  async findActiveMembershipsForUser(userId) {
    return memberships.filter((membership) => membership.userId === userId && membership.status === 'ACTIVE');
  },
  async findActiveMembershipById(userId, membershipId) {
    return memberships.find((membership) => membership.userId === userId && membership.id === membershipId && membership.status === 'ACTIVE') ?? null;
  },
};

const authService = createAuthService(repository, secret);
const app = express();
app.use(express.json());
app.use('/api/auth', createAuthRouter(authService));
app.get('/api/owner-only', createAuthenticationMiddleware(authService.authenticate), requireOwner, (_request, response) => {
  response.status(200).json({ success: true, data: { owner: true } });
});
app.use(errorHandler);

async function request(path: string, options: RequestInit = {}) {
  return fetch(`${baseUrl}${path}`, options);
}

async function login(email = users[0]!.email, passwordValue = password, organizationSlug?: string) {
  return request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: passwordValue, ...(organizationSlug ? { organizationSlug } : {}) }),
  });
}

before(async () => {
  passwordHash = await bcrypt.hash(password, 4);
  users[0]!.passwordHash = passwordHash;
  users[1]!.passwordHash = passwordHash;
  memberships = [
    makeMembership({ id: membershipA, userId: userA, organizationId: orgA, organizationName: 'ABC Technologies', organizationSlug: 'abc-technologies', membershipType: 'OWNER', user: { id: userA, name: 'Alice Owner', email: users[0]!.email } }),
    makeMembership({ id: membershipB, userId: userB, organizationId: orgB, organizationName: 'XYZ Solutions', organizationSlug: 'xyz-solutions', membershipType: 'MEMBER', user: { id: userB, name: 'Bob Member', email: users[1]!.email } }),
  ];
  server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  server.close();
  await once(server, 'close');
});

test('correct login returns a signed token with identity and membership only', async () => {
  const response = await login(users[0]!.email, password, 'abc-technologies');
  assert.equal(response.status, 200);
  const body = await response.json() as { data: { accessToken: string; organization: { slug: string } } };
  const claims = jwt.decode(body.data.accessToken) as jwt.JwtPayload;
  assert.equal(body.data.organization.slug, 'abc-technologies');
  assert.equal(claims.sub, userA);
  assert.equal(claims.membershipId, membershipA);
  assert.equal('permissions' in claims, false);
});

test('incorrect password is rejected', async () => {
  const response = await login(users[0]!.email, 'wrong-password', 'abc-technologies');
  assert.equal(response.status, 401);
});

test('missing bearer token is rejected', async () => {
  const response = await request('/api/auth/me');
  assert.equal(response.status, 401);
});

test('invalid bearer token is rejected', async () => {
  const response = await request('/api/auth/me', { headers: { authorization: 'Bearer not-a-signed-token' } });
  assert.equal(response.status, 401);
});

test('membership deactivation takes effect on the next protected request', async () => {
  const loginResponse = await login(users[0]!.email, password, 'abc-technologies');
  const loginBody = await loginResponse.json() as { data: { accessToken: string } };
  memberships[0] = { ...memberships[0]!, status: 'SUSPENDED' };
  const response = await request('/api/auth/me', { headers: { authorization: `Bearer ${loginBody.data.accessToken}` } });
  memberships[0] = { ...memberships[0]!, status: 'ACTIVE' };
  assert.equal(response.status, 403);
});

test('organization context cannot be switched with request parameters or another user membership ID', async () => {
  const loginResponse = await login(users[0]!.email, password, 'abc-technologies');
  const loginBody = await loginResponse.json() as { data: { accessToken: string } };
  const response = await request('/api/auth/me?organizationId=' + orgB, { headers: { authorization: `Bearer ${loginBody.data.accessToken}` } });
  const body = await response.json() as { data: { organization: { id: string; slug: string } } };
  assert.equal(response.status, 200);
  assert.equal(body.data.organization.id, orgA);
  assert.equal(body.data.organization.slug, 'abc-technologies');

  const forgedContextToken = jwt.sign({ sub: userA, membershipId: membershipB }, secret, { issuer: 'crm-api', audience: 'crm-client' });
  const crossMembershipResponse = await request('/api/auth/me', { headers: { authorization: `Bearer ${forgedContextToken}` } });
  assert.equal(crossMembershipResponse.status, 403);
});

test('owner authorization rejects members while allowing owners', async () => {
  const memberLogin = await login(users[1]!.email, password, 'xyz-solutions');
  const memberBody = await memberLogin.json() as { data: { accessToken: string } };
  const memberResponse = await request('/api/owner-only', { headers: { authorization: `Bearer ${memberBody.data.accessToken}` } });
  assert.equal(memberResponse.status, 403);

  const ownerLogin = await login(users[0]!.email, password, 'abc-technologies');
  const ownerBody = await ownerLogin.json() as { data: { accessToken: string } };
  const ownerResponse = await request('/api/owner-only', { headers: { authorization: `Bearer ${ownerBody.data.accessToken}` } });
  assert.equal(ownerResponse.status, 200);
});
