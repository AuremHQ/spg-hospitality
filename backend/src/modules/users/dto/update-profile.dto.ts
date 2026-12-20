import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * PATCH /users/me body (blueprint §4, §11; Item 2, Dec 5 2026).
 *
 * The roles ARE the user types (blueprint §3): a user picks their role
 * on the onboarding card, so `role` may move between the four
 * self-service roles only (customer / driver / guide / company).
 * Admin roles are never settable here — an admin role is granted by a
 * super admin, never by the user.
 *
 * Only the fields for the user's own role are used; the rest stay
 * null. Validation is per-field, not per-role — the app already
 * enforces the mandatory fields on the card before sending.
 */
export const SELF_SERVICE_ROLES = [
  'customer',
  'driver',
  'guide',
  'company',
] as const;

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsEnum(SELF_SERVICE_ROLES)
  role?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  languages?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  area?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  vehicleReg?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  vehicleCategory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  companyName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  managerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(15)
  contactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  country?: string;
}
