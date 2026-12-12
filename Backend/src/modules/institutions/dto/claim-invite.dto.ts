import { IsString, MaxLength, MinLength } from 'class-validator';

/** The invited institution's owner chooses their admin credentials. */
export class ClaimInviteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  adminUsername: string;

  @IsString()
  @MinLength(8)
  adminPassword: string;
}
