import { Schema, model, type InferSchemaType } from 'mongoose';

const permissionTemplateSchema = new Schema(
  {
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    permissions: {
      leads: {
        view: { type: Boolean, required: true, default: false },
        create: { type: Boolean, required: true, default: false },
        edit: { type: Boolean, required: true, default: false },
        delete: { type: Boolean, required: true, default: false },
        assign: { type: Boolean, required: true, default: false },
        export: { type: Boolean, required: true, default: false },
        visibility: { type: String, enum: ['ASSIGNED', 'ALL'], required: true, default: 'ASSIGNED' },
      },
    },
  },
  { timestamps: true },
);

permissionTemplateSchema.index({ organizationId: 1, name: 1 }, { unique: true });

export type PermissionTemplateDocument = InferSchemaType<typeof permissionTemplateSchema>;
export const PermissionTemplate = model('PermissionTemplate', permissionTemplateSchema);
