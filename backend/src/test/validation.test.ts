import assert from 'node:assert/strict';
import test from 'node:test';
import { createPermissionTemplateSchema } from '../modules/permissions/permission-template.schemas.js';
import { createMemberSchema } from '../modules/memberships/membership.schemas.js';

test('permission templates accept supported permission keys and visibility', () => {
  const parsed = createPermissionTemplateSchema.parse({
    name: 'Assigned Leads',
    permissions: { leads: { view: true, create: false, edit: false, delete: false, assign: false, export: false, visibility: 'ASSIGNED' } },
  });
  assert.equal(parsed.permissions.leads.visibility, 'ASSIGNED');
});

test('member input rejects client supplied membership type and organization', () => {
  const result = createMemberSchema.safeParse({
    userId: '507f1f77bcf86cd799439011', permissionTemplateId: '507f1f77bcf86cd799439012',
    membershipType: 'OWNER', organizationId: '507f1f77bcf86cd799439013',
  });
  assert.equal(result.success, false);
});
