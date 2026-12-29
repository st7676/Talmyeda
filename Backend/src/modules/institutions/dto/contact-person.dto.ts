import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ContactPersonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  role: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  phone: string;

  @IsEmail()
  @MaxLength(254)
  email: string;
}
