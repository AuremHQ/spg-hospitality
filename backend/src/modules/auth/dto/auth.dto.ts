import {
  IsArray,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';

/** A login PIN is 4–6 digits (blueprint §12, §13; Item 4, Dec 5 2026). */
export const PIN_RE = /^\d{4,6}$/;

/** Roles a user can pick for themselves at registration. */
export const SELF_SERVICE_ROLES = ['customer', 'driver', 'guide', 'company'] as const;

export class RegisterDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^(\+91)?[6-9]\d{9}$/, { message: 'Enter a valid Indian mobile number' })
  phone!: string;

  @IsString()
  @IsNotEmpty()
  @Length(1, 128)
  name!: string;

  @IsString()
  @IsIn(SELF_SERVICE_ROLES)
  role!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(PIN_RE, { message: 'PIN must be 4 to 6 digits' })
  pin!: string;

  @IsOptional()
  @IsString()
  @Length(1, 128)
  deviceId?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  // Per-role profile fields (blueprint §4, §11; Item 2). Stored on the
  // user at registration so the admin approval queue can see them.
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  languages?: string[];

  @IsOptional()
  @IsString()
  @Length(1, 120)
  area?: string;

  @IsOptional()
  @IsString()
  @Length(1, 20)
  vehicleReg?: string;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  vehicleCategory?: string;

  @IsOptional()
  @IsString()
  @Length(1, 160)
  companyName?: string;

  @IsOptional()
  @IsString()
  @Length(1, 120)
  managerName?: string;

  @IsOptional()
  @IsString()
  @Length(1, 15)
  contactPhone?: string;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  country?: string;
}

export class LoginPinDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^(\+91)?[6-9]\d{9}$/, { message: 'Enter a valid Indian mobile number' })
  phone!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(PIN_RE, { message: 'PIN must be 4 to 6 digits' })
  pin!: string;

  @IsOptional()
  @IsString()
  @Length(1, 128)
  deviceId?: string;
}

export class ChangePinDto {
  @IsString()
  @IsNotEmpty()
  @Matches(PIN_RE, { message: 'PIN must be 4 to 6 digits' })
  oldPin!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(PIN_RE, { message: 'PIN must be 4 to 6 digits' })
  newPin!: string;
}

export class AdminResetPinDto {
  @IsString()
  @IsNotEmpty()
  @Matches(PIN_RE, { message: 'PIN must be 4 to 6 digits' })
  newPin!: string;
}

export class SendOtpDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^(\+91)?[6-9]\d{9}$/, { message: 'Enter a valid Indian mobile number' })
  phone!: string;

  @IsOptional()
  @IsString()
  @Length(1, 128)
  deviceId?: string;
}

export class VerifyOtpDto {
  @IsString()
  @IsNotEmpty()
  phone!: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\d{6}$/, { message: 'OTP must be 6 digits' })
  otp!: string;

  @IsOptional()
  @IsString()
  @Length(1, 128)
  deviceId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 128)
  name?: string;
}

export class RefreshDto {
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;

  @IsOptional()
  @IsString()
  deviceId?: string;
}

export class AdminLoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: '2FA code must be 6 digits' })
  totpCode?: string;
}
