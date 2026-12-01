import { Schema, model, type InferSchemaType } from 'mongoose';

const rbacAuditLogSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    actorMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    actorName: { type: String, required: true, trim: true, maxlength: 160 },
    actorEmail: { type: String, required: true, trim: true, maxlength: 254 },
    action: {
      type: String,
      required: true,
      enum: ['TEMPLATE_CREATED', 'TEMPLATE_UPDATED', 'TEMPLATE_DELETED', 'TEMPLATE_ASSIGNED'],
    },
    targetType: { type: String, required: true, enum: ['TEMPLATE', 'MEMBERSHIP'] },
    targetId: { type: String, required: true, trim: true },
    targetName: { type: String, required: true, trim: true, maxlength: 160 },
    summary: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

rbacAuditLogSchema.index({ organizationId: 1, createdAt: -1 });

export type RbacAuditLogDocument = InferSchemaType<typeof rbacAuditLogSchema>;
export const RbacAuditLog = model('RbacAuditLog', rbacAuditLogSchema);
