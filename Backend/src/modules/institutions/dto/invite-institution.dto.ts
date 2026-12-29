import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Type } from 'class-transformer';
import { IsDefined, ValidateNested } from 'class-validator';
import { ContactPersonDto } from './contact-person.dto';

/** SUPER_ADMIN invites an institution: creates it (Invited) and emails a personal link. */
export class InviteInstitutionDto {
  @IsEmail()
  @MaxLength(254)
  email: string;

  /** The institution is created under this name, in status Invited. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  institutionName: string;

  @IsDefined()
  @ValidateNested()
  @Type(() => ContactPersonDto)
  contactPerson: ContactPersonDto;
}
