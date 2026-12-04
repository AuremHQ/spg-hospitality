import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Body for POST /admin/restaurants/:id/reject and /admin/menus/:id/reject. */
export class RejectDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
