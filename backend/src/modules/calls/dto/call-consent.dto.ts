import { IsBoolean } from 'class-validator';

/** Record the caller's call-recording consent (blueprint §5). */
export class CallConsentDto {
  @IsBoolean()
  consent!: boolean;
}
