import { Schema, model, type InferSchemaType } from 'mongoose';

const leadSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    assignedToMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', default: null },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: '' },
    phone: { type: String, trim: true, maxlength: 40, default: '' },
    company: { type: String, trim: true, maxlength: 160, default: '' },
    status: { type: String, required: true, enum: ['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED', 'LOST'], default: 'NEW' },
  },
  { timestamps: true },
);

leadSchema.index({ organizationId: 1, assignedToMembershipId: 1, createdAt: -1 });
leadSchema.index({ organizationId: 1, status: 1, createdAt: -1 });
leadSchema.index({ organizationId: 1, email: 1 });
leadSchema.index({ organizationId: 1, name: 1 });

export type LeadDocument = InferSchemaType<typeof leadSchema>;
export const Lead = model('Lead', leadSchema);
