import { z } from 'zod';

export const permissionsSchema = z.object({
  leads: z.object({
    view: z.boolean(),
    create: z.boolean(),
    edit: z.boolean(),
    delete: z.boolean(),
    assign: z.boolean(),
    export: z.boolean(),
    visibility: z.enum(['ASSIGNED', 'ALL']),
  }).strict(),
}).strict();

export const createPermissionTemplateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).default(''),
  permissions: permissionsSchema,
}).strict();

export const updatePermissionTemplateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  permissions: permissionsSchema.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field must be updated');

export const permissionTemplateIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const assignPermissionTemplateSchema = z.object({
  permissionTemplateId: permissionTemplateIdSchema,
}).strict();

export type PermissionConfiguration = z.infer<typeof permissionsSchema>;
export type CreatePermissionTemplateInput = z.infer<typeof createPermissionTemplateSchema>;
export type UpdatePermissionTemplateInput = z.infer<typeof updatePermissionTemplateSchema>;
