import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { RemittancePeriod } from '../commissions.service';

export class UpdateCommissionSettingsDto {
  /** Commission % of the driver/guide fee (Model A, blueprint §7). */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  rate?: number;

  /** Remittance period (blueprint §16 Q3, still open — configurable, never hardcoded). */
  @IsOptional()
  @IsString()
  remittancePeriod?: RemittancePeriod;
}

export class SubmitRemittanceDto {
  @IsString()
  commissionId!: string;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankRef?: string;
}

export class ListCommissionsDto {
  driverId?: string;
  guideId?: string;
  status?: string;
}
