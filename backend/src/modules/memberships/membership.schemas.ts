import { z } from 'zod';

export const createMemberSchema = z.object({
  userId: z.string().regex(/^[a-f\d]{24}$/i),
  permissionTemplateId: z.string().regex(/^[a-f\d]{24}$/i),
  status: z.enum(['ACTIVE', 'INVITED', 'SUSPENDED']).default('INVITED'),
}).strict();
