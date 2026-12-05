import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Types } from 'mongoose';
import { CurrentUser, Public, Roles } from '../../common/decorators';
import { InstitutionStatus, Role } from '../../common/enums';
import { AppError } from '../../common/errors/app-error';
import type { AuthenticatedUser } from '../../common/interfaces';
import { InstitutionsService } from './institutions.service';
import { RegisterInstitutionDto } from './dto/register-institution.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly institutionsService: InstitutionsService) {}

  /**
   * POST /institutions/register — spec section 69. Public.
   * Each call creates an institution + admin user, so it is capped far more
   * tightly than other public routes: 5 per hour per IP. A filled honeypot
   * field (`website`) is treated as a bot and silently ignored.
   */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('register')
  register(@Body() dto: RegisterInstitutionDto) {
    if (dto.website) {
      // Look like a success so the bot doesn't retry/adapt; nothing is created.
      return {
        institutionId: new Types.ObjectId().toString(),
        status: InstitutionStatus.Pending,
      };
    }
    return this.institutionsService.register(dto);
  }

  /** GET /institutions/me — spec section 69. Administrator only. */
  @Roles(Role.Admin)
  @Get('me')
  getMe(@CurrentUser() admin: AuthenticatedUser) {
    return this.institutionsService.getMe(this.requireInstitution(admin));
  }

  /** PUT /institutions/settings — spec section 69. Administrator only. */
  @Roles(Role.Admin)
  @Put('settings')
  updateSettings(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: UpdateSettingsDto,
  ) {
    return this.institutionsService.updateSettings(
      this.requireInstitution(admin),
      dto,
    );
  }

  private requireInstitution(user: AuthenticatedUser): string {
    if (!user.institutionId) {
      throw AppError.forbidden(
        'Action requires an institution-scoped user',
        'NO_INSTITUTION',
      );
    }
    return user.institutionId;
  }
}
