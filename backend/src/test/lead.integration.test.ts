import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import { after, before, test } from 'node:test';
import express from 'express';
import { HttpError, errorHandler } from '../middleware/error-handler.js';
import type { AuthMembershipContext } from '../modules/auth/auth.types.js';
import type { AuthOperations } from '../modules/auth/auth.routes.js';
import { createLeadRouter } from '../modules/leads/lead.routes.js';
import type { LeadActivityInput, LeadActivityRecord, LeadRecord, LeadRepository, LeadScope } from '../modules/leads/lead.repository.js';
import { createLeadService } from '../modules/leads/lead.service.js';
import type { CreateLeadInput, LeadExportInput, LeadListInput, UpdateLeadInput } from '../modules/leads/lead.schemas.js';
import type { PermissionConfiguration } from '../modules/permissions/permission-template.schemas.js';

const orgA = '507f1f77bcf86cd799439011';
const orgB = '507f1f77bcf86cd799439012';
const memberA = '507f1f77bcf86cd799439013';
const memberB = '507f1f77bcf86cd799439014';
const memberOtherOrg = '507f1f77bcf86cd799439015';
const leadA1 = '507f1f77bcf86cd799439021';
const leadA2 = '507f1f77bcf86cd799439022';
const leadB1 = '507f1f77bcf86cd799439023';

let server: Server;
let baseUrl = '';
let nextLeadId = 30;
const date = new Date('2026-01-01T00:00:00.000Z');

function makeLead(input: Partial<LeadRecord> & Pick<LeadRecord, 'id' | 'organizationId' | 'assignedToMembershipId' | 'name'>): LeadRecord {
  return {
    id: input.id,
    organizationId: input.organizationId,
    assignedToMembershipId: input.assignedToMembershipId,
    name: input.name,
    email: input.email ?? '',
    phone: input.phone ?? '',
    company: input.company ?? '',
    status: input.status ?? 'NEW',
    createdAt: input.createdAt ?? date,
    updatedAt: input.updatedAt ?? date,
  };
}

const leads: LeadRecord[] = [
  makeLead({ id: leadA1, organizationId: orgA, assignedToMembershipId: memberA, name: 'Alpha Account', email: 'alpha@example.com', company: 'Alpha Company' }),
  makeLead({ id: leadA2, organizationId: orgA, assignedToMembershipId: memberB, name: 'Beta Account', email: 'beta@example.com', company: 'Beta Company' }),
  makeLead({ id: leadB1, organizationId: orgB, assignedToMembershipId: memberOtherOrg, name: 'Foreign Account', email: 'foreign@example.com', company: 'Foreign Company' }),
];

function makeContext(input: {
  membershipId: string;
  organizationId: string;
  membershipType?: 'OWNER' | 'MEMBER';
  name: string;
}): AuthMembershipContext {
  const userId = `${input.membershipId.slice(0, 12)}000000000001`;
  return {
    id: input.membershipId,
    userId,
    organizationId: input.organizationId,
    organizationName: input.organizationId === orgA ? 'ABC Technologies' : 'XYZ Solutions',
    organizationSlug: input.organizationId === orgA ? 'abc-technologies' : 'xyz-solutions',
    membershipType: input.membershipType ?? 'MEMBER',
    status: 'ACTIVE',
    permissionTemplateId: '507f1f77bcf86cd799439099',
    user: { id: userId, name: input.name, email: `${input.name.toLowerCase().replaceAll(' ', '.')}@example.com` },
  };
}

const contexts: Record<string, AuthMembershipContext> = {
  assigned: makeContext({ membershipId: memberA, organizationId: orgA, name: 'Assigned Member' }),
  all: makeContext({ membershipId: memberA, organizationId: orgA, name: 'All Leads Member' }),
  denied: makeContext({ membershipId: memberA, organizationId: orgA, name: 'Restricted Member' }),
  noView: makeContext({ membershipId: memberA, organizationId: orgA, name: 'No View Member' }),
  owner: makeContext({ membershipId: '507f1f77bcf86cd799439016', organizationId: orgA, membershipType: 'OWNER', name: 'Owner' }),
};

function permissions(visibility: 'ASSIGNED' | 'ALL', overrides: Partial<PermissionConfiguration['leads']> = {}): PermissionConfiguration {
  return { leads: { view: true, create: true, edit: true, delete: true, assign: true, export: true, visibility, ...overrides } };
}

const configurations: Record<string, PermissionConfiguration> = {
  assigned: permissions('ASSIGNED'),
  all: permissions('ALL'),
  denied: permissions('ASSIGNED', { create: false, edit: false, delete: false, assign: false, export: false }),
  noView: permissions('ASSIGNED', { view: false }),
};

const auth: AuthOperations = {
  async login() { throw new Error('Login is not part of the lead router test'); },
  async authenticate(token) {
    const context = contexts[token];
    if (!context) throw new HttpError(401, 'Invalid test token');
    return context;
  },
};

function withinScope(lead: LeadRecord, scope: LeadScope): boolean {
  return lead.organizationId === scope.organizationId
    && (!scope.assignedToMembershipId || lead.assignedToMembershipId === scope.assignedToMembershipId);
}

function matches(lead: LeadRecord, input: { search?: string | undefined; status?: string | undefined }): boolean {
  if (input.status && lead.status !== input.status) return false;
  if (!input.search) return true;
  const search = input.search.toLowerCase();
  return [lead.name, lead.email, lead.phone, lead.company].some((value) => value.toLowerCase().includes(search));
}

const activities: LeadActivityRecord[] = [];
let nextActivityId = 100;

const repository: LeadRepository = {
  async list(scope, input: LeadListInput) {
    const visible = leads.filter((lead) => withinScope(lead, scope) && matches(lead, input));
    const offset = (input.page - 1) * input.limit;
    return { items: visible.slice(offset, offset + input.limit), total: visible.length };
  },
  async export(scope, input: LeadExportInput) {
    return leads.filter((lead) => withinScope(lead, scope) && matches(lead, input));
  },
  async findById(scope, leadId) {
    const lead = leads.find((candidate) => candidate.id === leadId && withinScope(candidate, scope));
    return lead ? { ...lead } : null;
  },
  async create(organizationId, assignedToMembershipId, input: CreateLeadInput) {
    nextLeadId += 1;
    const lead = makeLead({
      id: nextLeadId.toString(16).padStart(24, '0'),
      organizationId,
      assignedToMembershipId,
      name: input.name,
      ...(input.email === undefined ? {} : { email: input.email }),
      ...(input.phone === undefined ? {} : { phone: input.phone }),
      ...(input.company === undefined ? {} : { company: input.company }),
      ...(input.status === undefined ? {} : { status: input.status }),
    });
    leads.push(lead);
    return lead;
  },
  async update(scope, leadId, input: UpdateLeadInput) {
    const lead = leads.find((candidate) => candidate.id === leadId && withinScope(candidate, scope));
    if (!lead) return null;
    Object.assign(lead, input, { updatedAt: new Date() });
    return lead;
  },
  async delete(scope, leadId) {
    const index = leads.findIndex((lead) => lead.id === leadId && withinScope(lead, scope));
    if (index < 0) return false;
    leads.splice(index, 1);
    return true;
  },
  async assign(scope, leadId, assignedToMembershipId) {
    const lead = leads.find((candidate) => candidate.id === leadId && withinScope(candidate, scope));
    if (!lead) return 'LEAD_NOT_FOUND';
    const allowedMembers = [memberA, memberB, memberOtherOrg].filter((id) => id !== memberOtherOrg || scope.organizationId === orgB);
    if (!allowedMembers.includes(assignedToMembershipId)) return 'INVALID_ASSIGNEE';
    lead.assignedToMembershipId = assignedToMembershipId;
    return 'ASSIGNED';
  },
  async recordActivity(input: LeadActivityInput) {
    nextActivityId += 1;
    activities.unshift({
      id: nextActivityId.toString(16).padStart(24, '0'),
      leadId: input.leadId,
      actorMembershipId: input.actorMembershipId,
      actorName: input.actorName,
      actorEmail: input.actorEmail,
      action: input.action,
      summary: input.summary,
      createdAt: new Date(),
    });
  },
  async listActivities(scope, leadId) {
    const visibleLead = leads.find((lead) => lead.id === leadId && withinScope(lead, scope));
    if (!visibleLead) return null;
    return activities.filter((activity) => activity.leadId === leadId);
  },
};

const leadService = createLeadService(repository);
const app = express();
app.use(express.json());
app.use('/api/leads', createLeadRouter(leadService, auth, async (context) => {
  return context.membershipType === 'OWNER' ? null : configurations[context.user.name === 'All Leads Member' ? 'all' : context.user.name === 'Restricted Member' ? 'denied' : context.user.name === 'No View Member' ? 'noView' : 'assigned']!;
}));
app.use(errorHandler);

async function request(path: string, token: keyof typeof contexts, method = 'GET', body?: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

before(async () => {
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

test('ASSIGNED visibility filters list, search, details, edits, deletes, and CSV export', async () => {
  const listResponse = await request('/api/leads?page=1&limit=10', 'assigned');
  const listBody = await listResponse.json() as { data: LeadRecord[]; pagination: { total: number; pages: number } };
  assert.equal(listBody.pagination.total, 1);
  assert.deepEqual(listBody.data.map((lead) => lead.id), [leadA1]);

  const searchResponse = await request('/api/leads?search=Beta', 'assigned');
  const searchBody = await searchResponse.json() as { data: LeadRecord[]; pagination: { total: number } };
  assert.equal(searchBody.pagination.total, 0);
  assert.equal((await request(`/api/leads/${leadA2}`, 'assigned')).status, 404);
  assert.equal((await request(`/api/leads/${leadA2}`, 'assigned', 'PATCH', { name: 'Changed' })).status, 404);
  assert.equal((await request(`/api/leads/${leadA2}`, 'assigned', 'DELETE')).status, 404);

  const csvResponse = await request('/api/leads/export', 'assigned');
  const csv = await csvResponse.text();
  assert.equal(csvResponse.headers.get('content-type'), 'text/csv; charset=utf-8');
  assert.match(csv, /Alpha Account/);
  assert.doesNotMatch(csv, /Beta Account|Foreign Account/);
});

test('ALL visibility includes every organization lead but never another organization', async () => {
  const response = await request('/api/leads?limit=1&page=1', 'all');
  const body = await response.json() as { data: LeadRecord[]; pagination: { total: number; pages: number } };
  assert.equal(body.pagination.total, 2);
  assert.equal(body.data.length, 1);
  assert.equal(body.pagination.pages, 2);

  const exportResponse = await request('/api/leads/export', 'all');
  const csv = await exportResponse.text();
  assert.match(csv, /Alpha Account/);
  assert.match(csv, /Beta Account/);
  assert.doesNotMatch(csv, /Foreign Account/);
  assert.equal((await request(`/api/leads/${leadB1}`, 'all')).status, 404);
});

test('cross-organization leads cannot be read, edited, deleted, or exported', async () => {
  for (const token of ['assigned', 'all'] as const) {
    assert.equal((await request(`/api/leads/${leadB1}`, token)).status, 404);
    assert.equal((await request(`/api/leads/${leadB1}`, token, 'PATCH', { name: 'Intrusion' })).status, 404);
    assert.equal((await request(`/api/leads/${leadB1}`, token, 'DELETE')).status, 404);
  }
  const response = await request('/api/leads/export', 'all');
  assert.doesNotMatch(await response.text(), /Foreign Account/);
});

test('permission checks reject unauthorized create, edit, delete, and CSV export', async () => {
  assert.equal((await request('/api/leads', 'noView')).status, 403);
  assert.equal((await request('/api/leads', 'denied', 'POST', { name: 'Blocked Lead' })).status, 403);
  assert.equal((await request(`/api/leads/${leadA1}`, 'denied', 'PATCH', { name: 'Blocked Edit' })).status, 403);
  assert.equal((await request(`/api/leads/${leadA1}`, 'denied', 'DELETE')).status, 403);
  assert.equal((await request(`/api/leads/${leadA1}/assign`, 'denied', 'PATCH', { assignedToMembershipId: memberB })).status, 403);
  const exportResponse = await request('/api/leads/export', 'denied');
  assert.equal(exportResponse.status, 403);
  assert.match(exportResponse.headers.get('content-type') ?? '', /application\/json/);
});

test('create derives organization and assignee from authenticated membership', async () => {
  const forged = await request('/api/leads', 'assigned', 'POST', { name: 'Forged Tenant', organizationId: orgB });
  assert.equal(forged.status, 400);
  const response = await request('/api/leads', 'assigned', 'POST', { name: 'Created Lead' });
  const body = await response.json() as { data: LeadRecord };
  assert.equal(response.status, 201);
  assert.equal(body.data.organizationId, orgA);
  assert.equal(body.data.assignedToMembershipId, memberA);
});

test('assignment rejects another organization member and accepts a local active member', async () => {
  const invalid = await request(`/api/leads/${leadA1}/assign`, 'assigned', 'PATCH', { assignedToMembershipId: memberOtherOrg });
  assert.equal(invalid.status, 400);
  assert.equal((await request(`/api/leads/${leadA1}/assign`, 'assigned', 'PATCH', { assignedToMembershipId: memberB })).status, 200);
  assert.equal((await request(`/api/leads/${leadA1}`, 'assigned')).status, 404);
});

test('lead activity timeline records mutations and enforces tenant and ASSIGNED visibility', async () => {
  const createdResponse = await request('/api/leads', 'assigned', 'POST', { name: 'Timeline Lead', company: 'Timeline Co' });
  const createdBody = await createdResponse.json() as { data: LeadRecord };
  const leadId = createdBody.data.id;

  assert.equal((await request(`/api/leads/${leadId}`, 'assigned', 'PATCH', { status: 'QUALIFIED', company: 'Updated Co' })).status, 200);
  const timelineResponse = await request(`/api/leads/${leadId}/activities`, 'assigned');
  assert.equal(timelineResponse.status, 200);
  const timeline = await timelineResponse.json() as { data: LeadActivityRecord[] };
  assert.deepEqual(timeline.data.map((item) => item.action), ['UPDATED', 'STATUS_CHANGED', 'CREATED']);

  assert.equal((await request(`/api/leads/${leadA2}/activities`, 'assigned')).status, 404);
  assert.equal((await request(`/api/leads/${leadB1}/activities`, 'all')).status, 404);
  assert.equal((await request(`/api/leads/${leadId}/activities`, 'noView')).status, 403);
});
