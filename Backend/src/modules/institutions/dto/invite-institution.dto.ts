import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';

/** SUPER_ADMIN invites an institution to register, by email. */
export class InviteInstitutionDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  /** Optional, only used to personalise the greeting. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  institutionName?: string;
}
