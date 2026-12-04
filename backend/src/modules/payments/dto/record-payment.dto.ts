import { IsEnum, IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

/** Record a QR-direct payment (blueprint §6). UTR is exactly 12 digits. */
export class RecordPaymentDto {
  /** Amount paid in INR (whole rupees). Must be above zero. */
  @IsInt()
  @Min(1)
  amount!: number;

  /** Only UPI — the app never holds money and takes no cards. */
  @IsOptional()
  @IsEnum(['UPI'])
  method?: string;

  /** UPI reference number — exactly 12 digits when provided. */
  @IsOptional()
  @IsString()
  @Matches(/^\d{12}$/, { message: 'UTR must be exactly 12 digits' })
  utr?: string;

  /** Optional payment screenshot URL (sensitive PII, blueprint §13). */
  @IsOptional()
  @IsString()
  @MaxLength(512)
  screenshotUrl?: string;
}
