import 'dotenv/config';
import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { Membership } from '../modules/memberships/membership.model.js';
import { Organization } from '../modules/organizations/organization.model.js';
import { PermissionTemplate } from '../modules/permissions/permission-template.model.js';
import { Lead } from '../modules/leads/lead.model.js';
import { LeadActivity } from '../modules/leads/lead-activity.model.js';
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
      { name: 'Kabir Singh', email: 'kabir.member@abc-technologies.example.com', password: 'Kabir-Member-CRM-26!', membershipType: 'MEMBER' as const },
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

    const existingLeadCount = await Lead.countDocuments({ organizationId: organization._id });
    if (existingLeadCount === 0) {
      const orgMemberships = await Membership.find({ organizationId: organization._id }).lean();
      const memberUsers = await User.find({ _id: { $in: orgMemberships.map((m) => m.userId) } }).lean();
      const userById = new Map(memberUsers.map((u) => [u._id.toString(), u]));
      const members = orgMemberships.filter((m) => m.membershipType === 'MEMBER');
      const owner = orgMemberships.find((m) => m.membershipType === 'OWNER') ?? orgMemberships[0];
      const ownerUser = owner ? userById.get(owner.userId.toString()) : undefined;

      const sampleLeads =
        data.slug === 'abc-technologies'
          ? [
              { name: 'Aarav Mehta', email: 'aarav.mehta@finpulse.in', phone: '+91 98201 44120', company: 'FinPulse Labs', status: 'NEW' as const, assigneeIndex: 0 },
              { name: 'Priya Nair', email: 'priya@cloudbridge.io', phone: '+91 98450 31892', company: 'CloudBridge Systems', status: 'CONTACTED' as const, assigneeIndex: 0 },
              { name: 'Rohan Kapoor', email: 'rohan@veritasops.com', phone: '+91 98111 77430', company: 'Veritas Ops', status: 'QUALIFIED' as const, assigneeIndex: 1 },
              { name: 'Sneha Iyer', email: 'sneha@kinetix.co', phone: '+91 98765 11223', company: 'Kinetix Retail', status: 'CONVERTED' as const, assigneeIndex: 1 },
            ]
          : [
              { name: 'Daniel Brooks', email: 'daniel@northpeak.io', phone: '+1 415 555 0142', company: 'NorthPeak Logistics', status: 'NEW' as const, assigneeIndex: 0 },
              { name: 'Clara Jensen', email: 'clara@harborhealth.org', phone: '+1 415 555 0198', company: 'Harbor Health', status: 'QUALIFIED' as const, assigneeIndex: 0 },
            ];

      for (const sample of sampleLeads) {
        const assignee = members[sample.assigneeIndex] ?? owner;
        if (!assignee) continue;
        const createdLead = await Lead.create({
          organizationId: organization._id,
          assignedToMembershipId: assignee._id,
          name: sample.name,
          email: sample.email,
          phone: sample.phone,
          company: sample.company,
          status: sample.status,
        });
        if (owner && ownerUser) {
          await LeadActivity.create({
            organizationId: organization._id,
            leadId: createdLead._id,
            actorMembershipId: owner._id,
            actorName: ownerUser.name,
            actorEmail: ownerUser.email,
            action: 'CREATED',
            summary: `Created lead (${sample.status})`,
          });
        }
      }
    }
  }

  console.info('Seeded ABC Technologies and XYZ Solutions with six distinct demo accounts:');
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
