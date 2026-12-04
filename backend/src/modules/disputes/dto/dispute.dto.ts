import { IsString, MaxLength } from 'class-validator';

export class ResolveDisputeDto {
  /** The super admin's resolution note — recorded, never a verdict by the app. */
  @IsString()
  @MaxLength(2000)
  resolutionNote!: string;
}
