import 'dotenv/config';
import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Membership } from '../modules/memberships/membership.model.js';
import { Organization } from '../modules/organizations/organization.model.js';
import { PermissionTemplate } from '../modules/permissions/permission-template.model.js';
import { User } from '../modules/users/user.model.js';

const demoOrganizations = [
  {
    name: 'ABC Technologies',
    slug: 'abc-technologies',
    templateName: 'ABC Member Access',
    users: [
      { name: 'Ava Owner', email: 'ava.owner@abc-technologies.example.com', password: 'Ava-Owner-CRM-26!' , membershipType: 'OWNER' as const },
      { name: 'Noah Member', email: 'noah.member@abc-technologies.example.com', password: 'Noah-Member-CRM-26!', membershipType: 'MEMBER' as const },
      { name: 'Mia Member', email: 'mia.member@abc-technologies.example.com', password: 'Mia-Member-CRM-26!', membershipType: 'MEMBER' as const },
    ],
  },
  {
    name: 'XYZ Solutions',
    slug: 'xyz-solutions',
    templateName: 'XYZ Member Access',
    users: [
      { name: 'Oliver Owner', email: 'oliver.owner@xyz-solutions.example.com', password: 'Oliver-Owner-CRM-26!', membershipType: 'OWNER' as const },
      { name: 'Ella Member', email: 'ella.member@xyz-solutions.example.com', password: 'Ella-Member-CRM-26!', membershipType: 'MEMBER' as const },
    ],
  },
];

async function seed(): Promise<void> {
  await connectDatabase();
  for (const data of demoOrganizations) {
    const organization = await Organization.findOneAndUpdate(
      { slug: data.slug }, { name: data.name, slug: data.slug }, { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    const template = await PermissionTemplate.findOneAndUpdate(
      { organizationId: organization._id, name: data.templateName },
      {
        organizationId: organization._id,
        name: data.templateName,
        description: 'Seeded development permission template.',
        permissions: { leads: { view: true, create: true, edit: true, delete: false, assign: false, export: false, visibility: 'ASSIGNED' } },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    for (const userData of data.users) {
      const passwordHash = await bcrypt.hash(userData.password, 12);
      const user = await User.findOneAndUpdate(
        { email: userData.email },
        { name: userData.name, email: userData.email, passwordHash },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      await Membership.findOneAndUpdate(
        { userId: user._id, organizationId: organization._id },
        {
          userId: user._id,
          organizationId: organization._id,
          membershipType: userData.membershipType,
          permissionTemplateId: userData.membershipType === 'MEMBER' ? template._id : null,
          status: 'ACTIVE',
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
    }
  }

  console.info('Seeded ABC Technologies and XYZ Solutions with five distinct demo accounts:');
  for (const organization of demoOrganizations) {
    console.info(`\n${organization.name} (${organization.slug})`);
    for (const user of organization.users) console.info(`  ${user.membershipType}: ${user.email} / ${user.password}`);
  }
  await disconnectDatabase();
}

seed().catch(async (error: unknown) => {
  console.error('Seed failed', error);
  await disconnectDatabase();
  process.exitCode = 1;
});
