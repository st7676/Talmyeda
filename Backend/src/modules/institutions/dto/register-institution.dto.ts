import { IsOptional, IsString, MinLength } from 'class-validator';

/** Initial institution creation. Spec section 69. */
export class RegisterInstitutionDto {
  @IsString()
  institutionName: string;

  @IsString()
  adminUsername: string;

  @IsString()
  @MinLength(8)
  adminPassword: string;

  /**
   * Honeypot for the public registration form. The field is hidden in the UI,
   * so real users never fill it; bots that fill every input do, and their
   * request is silently dropped (see InstitutionsController.register).
   */
  @IsOptional()
  @IsString()
  website?: string;
}
