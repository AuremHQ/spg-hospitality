import { IsInt, IsString, MaxLength, Min } from 'class-validator';

export class JoinWaitlistDto {
  @IsInt()
  @Min(1)
  partySize!: number;

  /** Guest name given at the door — the restaurant calls the party by it. */
  @IsString()
  @MaxLength(120)
  guestName!: string;

  /** Guest phone — so the restaurant can call the party when a table frees. */
  @IsString()
  @MaxLength(15)
  guestPhone!: string;
}
