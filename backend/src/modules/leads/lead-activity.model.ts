import { Schema, model, type InferSchemaType } from 'mongoose';

const leadActivitySchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true },
    leadId: { type: Schema.Types.ObjectId, ref: 'Lead', required: true },
    actorMembershipId: { type: Schema.Types.ObjectId, ref: 'Membership', required: true },
    actorName: { type: String, required: true, trim: true, maxlength: 160 },
    actorEmail: { type: String, required: true, trim: true, maxlength: 254 },
    action: {
      type: String,
      required: true,
      enum: ['CREATED', 'UPDATED', 'STATUS_CHANGED', 'ASSIGNED'],
    },
    summary: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

leadActivitySchema.index({ organizationId: 1, leadId: 1, createdAt: -1 });

export type LeadActivityDocument = InferSchemaType<typeof leadActivitySchema>;
export const LeadActivity = model('LeadActivity', leadActivitySchema);
