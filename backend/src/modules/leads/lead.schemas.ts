import { z } from 'zod';

export const leadStatusSchema = z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST']);

export const createLeadSchema = z.object({
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email().max(254).optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional(),
  company: z.string().trim().max(160).optional(),
  status: leadStatusSchema.optional(),
}).strict();

export const updateLeadSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  email: z.string().trim().email().max(254).optional().or(z.literal('')),
  phone: z.string().trim().max(40).optional(),
  company: z.string().trim().max(160).optional(),
  status: leadStatusSchema.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field must be updated');

export const leadIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const listLeadsSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: leadStatusSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

export const assignLeadSchema = z.object({
  assignedToMembershipId: leadIdSchema,
}).strict();

export const exportLeadsSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: leadStatusSchema.optional(),
}).strict();

export type LeadStatus = z.infer<typeof leadStatusSchema>;
export type CreateLeadInput = z.infer<typeof createLeadSchema>;
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>;
export type LeadListInput = z.infer<typeof listLeadsSchema>;
export type LeadExportInput = z.infer<typeof exportLeadsSchema>;
