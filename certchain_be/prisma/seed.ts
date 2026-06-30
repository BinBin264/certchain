import { PrismaClient } from '../src/generated/prisma/client';
import { UserRole, UserStatus } from '../src/generated/prisma/enums';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding...');

  // Organization
  const org = await prisma.organization.upsert({
    where: { code: 'CERTCHAIN_CENTER' },
    update: {},
    create: {
      name: 'Trung tâm đào tạo CertChain',
      code: 'CERTCHAIN_CENTER',
      email: 'contact@certchain.edu.vn',
      phone: '0901234567',
      address: 'Đà Nẵng, Việt Nam',
    },
  });

  console.log('Organization:', org.name);

  const passwordHash = await bcrypt.hash('123456', 10);

  const platformOrg = await prisma.organization.upsert({
    where: { code: 'CERTCHAIN_PLATFORM' },
    update: {},
    create: {
      name: 'CertChain Platform',
      code: 'CERTCHAIN_PLATFORM',
      email: 'admin@certchain.local',
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@certchain.local' },
    update: {
      organizationId: platformOrg.id,
      passwordHash,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
    create: {
      organizationId: platformOrg.id,
      fullName: 'CertChain Admin',
      email: 'admin@certchain.local',
      passwordHash,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
  });

  console.log('Admin:', admin.email);

  // Manager
  const manager = await prisma.user.upsert({
    where: { email: 'manager@certchain.edu.vn' },
    update: {},
    create: {
      organizationId: org.id,
      fullName: 'Nguyễn Văn Manager',
      email: 'manager@certchain.edu.vn',
      passwordHash,
      role: UserRole.ISSUER_MANAGER,
      status: UserStatus.ACTIVE,
    },
  });

  console.log('Manager:', manager.email);

  // Staff
  const staff = await prisma.user.upsert({
    where: { email: 'staff@certchain.edu.vn' },
    update: {},
    create: {
      organizationId: org.id,
      fullName: 'Trần Thị Staff',
      email: 'staff@certchain.edu.vn',
      passwordHash,
      role: UserRole.ISSUER_STAFF,
      status: UserStatus.ACTIVE,
    },
  });

  console.log('Staff:', staff.email);
  console.log('Done! Password cho tất cả: 123456');
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
