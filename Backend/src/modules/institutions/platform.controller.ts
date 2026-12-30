import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../../common/decorators';
import { InstitutionStatus, Role } from '../../common/enums';
import { InviteInstitutionDto } from './dto/invite-institution.dto';
import { CreateInstitutionDto } from './dto/create-institution.dto';
import { QueryInstitutionsDto } from './dto/query-institutions.dto';
import { InstitutionsService } from './institutions.service';

/**
 * Platform-operator endpoints. SUPER_ADMIN only, never tenant-scoped.
 * Spec section 69.1.
 */
@Roles(Role.SuperAdmin)
@Controller('platform/institutions')
export class PlatformController {
  constructor(private readonly institutionsService: InstitutionsService) {}

  /**
   * GET /platform/institutions?status=Pending
   *
   * Bug fixed here: `status` and pagination used to be two separate
   * @Query() bindings (one loose param, one DTO). Since the global
   * ValidationPipe runs with forbidNonWhitelisted: true, the pagination DTO
   * — which didn't declare `status` — rejected every request that included
   * a status filter with "property status should not exist", silently
   * breaking this filter entirely. Found while wiring up the frontend's
   * platform-admin screen. Now a single combined DTO handles both.
   */
  @Get()
  list(@Query() query: QueryInstitutionsDto) {
    return this.institutionsService.listByStatus(query.status, query);
  }

  /**
   * POST /platform/institutions — SUPER_ADMIN adds an institution (and its
   * first Administrator) directly. Created as Active, skipping the approval
   * queue that public self-registration goes through.
   */
  @Post()
  create(@Body() dto: CreateInstitutionDto) {
    return this.institutionsService.register(dto, InstitutionStatus.Active);
  }

  /**
   * POST /platform/institutions/invite — creates the institution (status
   * Invited) and emails its owner a personal link. SUPER_ADMIN only; capped so
   * the endpoint can't be used to spam arbitrary addresses even with a
   * compromised token.
   */
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Post('invite')
  async invite(@Body() dto: InviteInstitutionDto) {
    const { institutionId, mode } = await this.institutionsService.invite(dto);
    return { sent: true, mode, institutionId };
  }

  /** POST /platform/institutions/:id/resend-invite — new personal link for an Invited institution. */
  @Throttle({ default: { limit: 20, ttl: 3_600_000 } })
  @Post(':id/resend-invite')
  async resendInvite(@Param('id') id: string) {
    const { mode } = await this.institutionsService.resendInvite(id);
    return { sent: true, mode };
  }

  @Post(':id/approve')
  approve(@Param('id') id: string) {
    return this.institutionsService.approve(id);
  }

  @Post(':id/suspend')
  suspend(@Param('id') id: string) {
    return this.institutionsService.suspend(id);
  }

  @Post(':id/reactivate')
  reactivate(@Param('id') id: string) {
    return this.institutionsService.reactivate(id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string) {
    return this.institutionsService.reject(id);
  }

  /** DELETE /platform/institutions/:id — remove an institution. */
  @Delete(':id')
  delete(@Param('id') id: string) {
    return this.institutionsService.delete(id);
  }

  /** GET /platform/institutions/:id/delete-preview — preview the deletion of an institution. */
  @Get(':id/delete-preview')
  getDeletePreview(@Param('id') id: string) {
    return this.institutionsService.getDeletePreview(id);
  }
}
