import 'dotenv/config';
import * as bcrypt from 'bcrypt';
import { AppDataSource } from '../data-source';
import { User } from '../entities/user.entity';
import { buildOtpAuthUrl, generateTotpSecret } from '../../common/utils/totp.util';

/**
 * Seeds the super admin ONLY from env vars — never hardcoded credentials.
 *   SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD (required)
 * Prints the TOTP otpauth URL ONCE — scan it into an authenticator app,
 * then delete this output. Re-running the seed is a no-op if the user exists.
 */
async function main(): Promise<void> {
  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error('Seed needs SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD in .env');
  }
  if (password.length < 12) {
    throw new Error('SUPER_ADMIN_PASSWORD must be at least 12 characters');
  }
  await AppDataSource.initialize();
  const repo = AppDataSource.getRepository(User);
  const existing = await repo.findOne({ where: { email } });
  if (existing) {
    console.log(`Super admin already exists: ${email} — nothing to do.`);
    await AppDataSource.destroy();
    return;
  }
  const totpSecret = generateTotpSecret();
  const user = repo.create({
    email,
    name: 'SPG Super Admin',
    role: 'super_admin',
    status: 'active',
    passwordHash: await bcrypt.hash(password, 12),
    totpSecret,
    totpEnabled: true,
  });
  await repo.save(user);
  console.log(`Super admin created: ${email}`);
  console.log(
    '2FA (TOTP) is ENABLED. Scan this URL into your authenticator app ONCE, then delete this output:',
  );
  console.log(buildOtpAuthUrl(totpSecret, email));
  await AppDataSource.destroy();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
