import { IsString, MinLength } from 'class-validator';

/**
 * Institution + first Administrator. Used as-is by the SUPER_ADMIN's direct
 * "add institution" route, and extended with a spam honeypot for the public
 * self-registration form (see RegisterInstitutionDto).
 */
export class CreateInstitutionDto {
  @IsString()
  institutionName: string;

  @IsString()
  adminUsername: string;

  @IsString()
  @MinLength(8)
  adminPassword: string;
}
