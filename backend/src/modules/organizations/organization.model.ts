import { Schema, model, type InferSchemaType } from 'mongoose';

const organizationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, lowercase: true, trim: true, match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
  },
  { timestamps: true },
);

organizationSchema.index({ slug: 1 }, { unique: true });

export type OrganizationDocument = InferSchemaType<typeof organizationSchema>;
export const Organization = model('Organization', organizationSchema);
