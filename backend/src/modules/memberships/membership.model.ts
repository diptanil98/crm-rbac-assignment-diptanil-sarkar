import { Schema, model, type InferSchemaType } from 'mongoose';

const membershipSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    membershipType: { type: String, enum: ['OWNER', 'MEMBER'], required: true },
    permissionTemplateId: { type: Schema.Types.ObjectId, ref: 'PermissionTemplate', default: null },
    status: { type: String, enum: ['ACTIVE', 'INVITED', 'SUSPENDED'], required: true, default: 'ACTIVE' },
  },
  { timestamps: true },
);

membershipSchema.index({ userId: 1, organizationId: 1 }, { unique: true });
membershipSchema.index({ organizationId: 1, membershipType: 1, status: 1 });
membershipSchema.index({ organizationId: 1, permissionTemplateId: 1 });

export type MembershipDocument = InferSchemaType<typeof membershipSchema>;
export const Membership = model('Membership', membershipSchema);
