import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import {
  SELF_SERVICE_ROLES,
  UpdateProfileDto,
} from './update-profile.dto';

describe('UpdateProfileDto (Item 2 — PATCH /users/me)', () => {
  async function errorsFor(body: Record<string, unknown>) {
    return validate(plainToInstance(UpdateProfileDto, body));
  }

  it('accepts a guide profile', async () => {
    const errors = await errorsFor({
      role: 'guide',
      name: 'Asha',
      languages: ['English', 'Hindi'],
      area: 'Mehrauli',
    });
    expect(errors).toHaveLength(0);
  });

  it('accepts a driver profile', async () => {
    const errors = await errorsFor({
      role: 'driver',
      vehicleReg: 'DL1A1234',
      vehicleCategory: 'SUV',
    });
    expect(errors).toHaveLength(0);
  });

  it('accepts a company profile', async () => {
    const errors = await errorsFor({
      role: 'company',
      companyName: 'Acme Travels',
      managerName: 'Priya',
      contactPhone: '+919876543210',
      country: 'India',
    });
    expect(errors).toHaveLength(0);
  });

  it('accepts an empty body (partial update)', async () => {
    expect(await errorsFor({})).toHaveLength(0);
  });

  it('rejects admin roles — a user cannot grant themselves admin', async () => {
    for (const role of ['super_admin', 'restaurant_admin', 'hotel_admin']) {
      const errors = await errorsFor({ role });
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('role');
    }
  });

  it('rejects a role that is not a user type', async () => {
    const errors = await errorsFor({ role: 'discount' });
    expect(errors.length).toBeGreaterThan(0);
  });

  it('rejects a non-string language and an over-long name', async () => {
    const langErrors = await errorsFor({ languages: ['English', 42] });
    expect(langErrors.length).toBeGreaterThan(0);
    const nameErrors = await errorsFor({ name: 'x'.repeat(121) });
    expect(nameErrors.length).toBeGreaterThan(0);
  });

  it('self-service roles are exactly the four user types', () => {
    expect([...SELF_SERVICE_ROLES].sort()).toEqual([
      'company',
      'customer',
      'driver',
      'guide',
    ]);
  });
});
