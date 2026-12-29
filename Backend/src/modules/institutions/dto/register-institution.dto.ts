import { Type } from 'class-transformer';
import { IsOptional, IsString, ValidateNested } from 'class-validator';
import { CreateInstitutionDto } from './create-institution.dto';
import { ContactPersonDto } from './contact-person.dto';

/** Public institution self-registration. Spec section 69. */
export class RegisterInstitutionDto extends CreateInstitutionDto {
  /**
   * Honeypot for the public registration form. The field is hidden in the UI,
   * so real users never fill it; bots that fill every input do, and their
   * request is silently dropped (see InstitutionsController.register).
   */
  @IsOptional()
  @IsString()
  website?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ContactPersonDto)
  contactPerson?: ContactPersonDto;
}
