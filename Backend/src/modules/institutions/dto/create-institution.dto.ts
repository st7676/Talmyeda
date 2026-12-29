import { Type } from 'class-transformer';
import {
  IsDefined,
  IsString,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ContactPersonDto } from './contact-person.dto';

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

  @ValidateIf(
    (dto: CreateInstitutionDto & { website?: string }) => !dto.website,
  )
  @IsDefined()
  @ValidateNested()
  @Type(() => ContactPersonDto)
  contactPerson: ContactPersonDto;
}
