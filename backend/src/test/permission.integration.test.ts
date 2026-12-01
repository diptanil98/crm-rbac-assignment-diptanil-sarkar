import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import { after, before, test } from 'node:test';
import express from 'express';
import { HttpError, errorHandler } from '../middleware/error-handler.js';
import { createAuthenticationMiddleware } from '../modules/auth/auth.middleware.js';
import type { AuthMembershipContext } from '../modules/auth/auth.types.js';
import type { AuthOperations } from '../modules/auth/auth.routes.js';
import { createRequirePermission } from '../modules/permissions/permission.middleware.js';
import type { PermissionRepository, PermissionTemplateRecord, RbacAuditLogInput, RbacAuditLogRecord } from '../modules/permissions/permission.repository.js';
import { createRbacRouter } from '../modules/permissions/permission.routes.js';
import { createPermissionService } from '../modules/permissions/permission.service.js';
import type { PermissionConfiguration, CreatePermissionTemplateInput, UpdatePermissionTemplateInput } from '../modules/permissions/permission-template.schemas.js';

const organizationA = '507f1f77bcf86cd799439011';
const organizationB = '507f1f77bcf86cd799439012';
const ownerMembershipId = '507f1f77bcf86cd799439013';
const memberMembershipId = '507f1f77bcf86cd799439014';
const foreignTemplateId = '507f1f77bcf86cd799439015';
let nextTemplateNumber = 16;
let permissionLoads = 0;
let server: Server;
let baseUrl = '';

interface FakeTemplate extends PermissionTemplateRecord {}

const templates = new Map<string, FakeTemplate>();
const auditLogs: Array<RbacAuditLogRecord & { organizationId: string }> = [];
let nextAuditId = 50;
const assignments = new Map<string, { organizationId: string; membershipType: 'OWNER' | 'MEMBER'; permissionTemplateId: string | null }>([
  [ownerMembershipId, { organizationId: organizationA, membershipType: 'OWNER', permissionTemplateId: null }],
  [memberMembershipId, { organizationId: organizationA, membershipType: 'MEMBER', permissionTemplateId: null }],
]);

const ownerContext: AuthMembershipContext = {
  id: ownerMembershipId,
  userId: '507f1f77bcf86cd799439021',
  organizationId: organizationA,
  organizationName: 'ABC Technologies',
  organizationSlug: 'abc-technologies',
  membershipType: 'OWNER',
  status: 'ACTIVE',
  permissionTemplateId: null,
  user: { id: '507f1f77bcf86cd799439021', name: 'Owner', email: 'owner@abc.example.com' },
};

const memberContext: AuthMembershipContext = {
  id: memberMembershipId,
  userId: '507f1f77bcf86cd799439022',
  organizationId: organizationA,
  organizationName: 'ABC Technologies',
  organizationSlug: 'abc-technologies',
  membershipType: 'MEMBER',
  status: 'ACTIVE',
  permissionTemplateId: null,
  user: { id: '507f1f77bcf86cd799439022', name: 'Member', email: 'member@abc.example.com' },
};

function authContext(token: string): AuthMembershipContext {
  if (token === 'owner') return ownerContext;
  if (token === 'member') {
    const assignment = assignments.get(memberMembershipId)!;
    return { ...memberContext, permissionTemplateId: assignment.permissionTemplateId };
  }
  throw new HttpError(401, 'Invalid test token');
}

const auth: AuthOperations = {
  async login() { throw new Error('Login is not part of this router test'); },
  async authenticate(token) { return authContext(token); },
};

const repository: PermissionRepository = {
  async createTemplate(orgId, input: CreatePermissionTemplateInput) {
    nextTemplateNumber += 1;
    const id = nextTemplateNumber.toString(16).padStart(24, '0');
    const now = new Date();
    const template: FakeTemplate = { id, organizationId: orgId, ...input, createdAt: now, updatedAt: now };
    templates.set(id, template);
    return template;
  },
  async listTemplates(orgId) {
    return [...templates.values()].filter((template) => template.organizationId === orgId);
  },
  async listMembers(orgId) {
    return [...assignments.entries()].filter(([, membership]) => membership.organizationId === orgId && membership.membershipType === 'MEMBER').map(([id]) => ({ id }));
  },
  async updateTemplate(orgId, templateId, input: UpdatePermissionTemplateInput) {
    const template = templates.get(templateId);
    if (!template || template.organizationId !== orgId) return null;
    Object.assign(template, input);
    return template;
  },
  async deleteTemplate(orgId, templateId) {
    const template = templates.get(templateId);
    if (!template || template.organizationId !== orgId) return 'NOT_FOUND';
    const inUse = [...assignments.values()].some((assignment) => assignment.organizationId === orgId && assignment.permissionTemplateId === templateId);
    if (inUse) return 'IN_USE';
    templates.delete(templateId);
    return 'DELETED';
  },
  async assignTemplate(orgId, membershipId, templateId) {
    const membership = assignments.get(membershipId);
    if (!membership || membership.organizationId !== orgId || membership.membershipType !== 'MEMBER') return 'MEMBERSHIP_NOT_FOUND';
    const template = templates.get(templateId);
    if (!template || template.organizationId !== orgId) return 'TEMPLATE_NOT_FOUND';
    membership.permissionTemplateId = templateId;
    return 'ASSIGNED';
  },
  async loadPermissions(orgId, templateId) {
    permissionLoads += 1;
    const template = templates.get(templateId);
    return template?.organizationId === orgId ? template.permissions : null;
  },
  async recordAuditLog(input: RbacAuditLogInput) {
    nextAuditId += 1;
    auditLogs.unshift({
      id: nextAuditId.toString(16).padStart(24, '0'),
      organizationId: input.organizationId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      targetName: input.targetName,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      summary: input.summary,
      createdAt: new Date(),
    });
  },
  async listAuditLogs(orgId, limit = 30) {
    return auditLogs.filter((entry) => entry.organizationId === orgId).slice(0, limit);
  },
};

const service = createPermissionService(repository);
const app = express();
app.use(express.json());
app.use('/api', createRbacRouter(service, auth));
const authenticateMember = createAuthenticationMiddleware(async (token) => authContext(token));
app.get('/api/test/leads/create', authenticateMember, createRequirePermission((context) => service.loadPermissions(context))('leads.create'), (_request, response) => {
  response.status(200).json({ success: true, data: { allowed: true } });
});
app.use(errorHandler);

async function request(path: string, token: 'owner' | 'member', method = 'GET', body?: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function permissions(create: boolean): PermissionConfiguration {
  return { leads: { view: true, create, edit: false, delete: false, assign: false, export: false, visibility: 'ASSIGNED' } };
}

function templateInput(name: string, create: boolean): CreatePermissionTemplateInput {
  return { name, description: '', permissions: permissions(create) };
}

before(async () => {
  templates.set(foreignTemplateId, {
    id: foreignTemplateId,
    organizationId: organizationB,
    name: 'XYZ Private',
    description: '',
    permissions: permissions(true),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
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

test('owners manage tenant templates and latest edits immediately change member access', async () => {
  const createResponse = await request('/api/permission-templates', 'owner', 'POST', templateInput('Team Base', false));
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json() as { data: { id: string; organizationId: string } };
  const templateId = created.data.id;
  assert.equal(created.data.organizationId, organizationA);

  const listResponse = await request('/api/permission-templates', 'owner');
  const list = await listResponse.json() as { data: Array<{ id: string }> };
  assert.equal(listResponse.status, 200);
  assert.equal(list.data.some((template) => template.id === foreignTemplateId), false);

  assert.equal((await request('/api/permission-templates', 'member')).status, 403);
  assert.equal((await request(`/api/permission-templates/${templateId}`, 'member', 'PATCH', { permissions: permissions(true) })).status, 403);
  assert.equal((await request(`/api/memberships/${memberMembershipId}/permission-template`, 'member', 'PATCH', { permissionTemplateId: templateId })).status, 403);

  const invalidPermissions = await request('/api/permission-templates', 'owner', 'POST', {
    ...templateInput('Invalid', true),
    permissions: { leads: { ...permissions(true).leads, impersonate: true } },
  });
  assert.equal(invalidPermissions.status, 400);

  assert.equal((await request(`/api/memberships/${memberMembershipId}/permission-template`, 'owner', 'PATCH', { permissionTemplateId: foreignTemplateId })).status, 404);
  assert.equal((await request(`/api/permission-templates/${foreignTemplateId}`, 'owner', 'PATCH', { name: 'Stolen' })).status, 404);
  assert.equal((await request(`/api/memberships/${memberMembershipId}/permission-template`, 'owner', 'PATCH', { permissionTemplateId: templateId })).status, 200);
  assert.equal((await request(`/api/permission-templates/${templateId}`, 'owner', 'DELETE')).status, 409);

  assert.equal((await request('/api/test/leads/create', 'member')).status, 403);
  const loadsBeforeGrant = permissionLoads;
  assert.equal((await request(`/api/permission-templates/${templateId}`, 'owner', 'PATCH', { permissions: permissions(true) })).status, 200);
  assert.equal((await request('/api/test/leads/create', 'member')).status, 200);
  assert.equal(permissionLoads, loadsBeforeGrant + 1);

  await request(`/api/permission-templates/${templateId}`, 'owner', 'PATCH', { permissions: permissions(false) });
  assert.equal((await request('/api/test/leads/create', 'member')).status, 403);

  const secondCreateResponse = await request('/api/permission-templates', 'owner', 'POST', templateInput('Replacement', false));
  const secondCreated = await secondCreateResponse.json() as { data: { id: string } };
  assert.equal((await request(`/api/memberships/${memberMembershipId}/permission-template`, 'owner', 'PATCH', { permissionTemplateId: secondCreated.data.id })).status, 200);
  assert.equal((await request(`/api/permission-templates/${templateId}`, 'owner', 'DELETE')).status, 200);

  assert.equal((await request('/api/rbac-audit-logs', 'member')).status, 403);
  const auditResponse = await request('/api/rbac-audit-logs', 'owner');
  assert.equal(auditResponse.status, 200);
  const auditBody = await auditResponse.json() as { data: RbacAuditLogRecord[] };
  assert.equal(auditBody.data[0]?.action, 'TEMPLATE_DELETED');
  assert.equal(auditBody.data.some((entry) => entry.action === 'TEMPLATE_ASSIGNED'), true);
});
