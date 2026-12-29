import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import { InstitutionStatus, Role } from '../../common/enums';
import { AppError } from '../../common/errors/app-error';
import { PaginatedResult } from '../../common/interfaces';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { hashPassword } from '../../common/utils/password.util';
import { MailService, type MailMode } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { ClaimInviteDto } from './dto/claim-invite.dto';
import { InviteInstitutionDto } from './dto/invite-institution.dto';
import { CreateInstitutionDto } from './dto/create-institution.dto';
import { RegisterInstitutionDto } from './dto/register-institution.dto';
import { ContactPersonDto } from './dto/contact-person.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { Institution, InstitutionDocument } from './schemas/institution.schema';
import {
  InstitutionSettings,
  InstitutionSettingsDocument,
} from './schemas/institution-settings.schema';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

@Injectable()
export class InstitutionsService {
  private readonly logger = new Logger(InstitutionsService.name);

  constructor(
    @InjectModel(Institution.name)
    private readonly institutionModel: Model<InstitutionDocument>,
    @InjectModel(InstitutionSettings.name)
    private readonly settingsModel: Model<InstitutionSettingsDocument>,
    private readonly usersService: UsersService,
    private readonly mailService: MailService,
    private readonly config: ConfigService,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  /**
   * Registers a new institution (spec section 69):
   * creates Institution (Pending), the Administrator User, and InstitutionSettings.
   *
   * `status` is Pending for public self-registration; the SUPER_ADMIN's direct
   * "add institution" flow (`POST /platform/institutions`) passes Active so no
   * separate approval step is needed.
   */
  async register(
    dto: CreateInstitutionDto | RegisterInstitutionDto,
    status: InstitutionStatus = InstitutionStatus.Pending,
  ): Promise<{ institutionId: string; status: InstitutionStatus }> {
    const institution = await this.institutionModel.create({
      name: dto.institutionName,
      ...('contactPerson' in dto ? { contactPerson: dto.contactPerson } : {}),
      status,
    });

    try {
      await this.provisionAdmin(
        institution._id,
        dto.adminUsername,
        await hashPassword(dto.adminPassword),
      );
    } catch (err) {
      // Roll back the institution shell if admin/settings creation fails,
      // so a failed registration doesn't leave an orphan tenant.
      await this.institutionModel.deleteOne({ _id: institution._id }).exec();
      throw err;
    }

    return {
      institutionId: institution._id.toString(),
      status: institution.status,
    };
  }

  /**
   * Creates the institution's settings and its first Administrator, in that
   * order, undoing the settings if the user can't be created (e.g. duplicate
   * username). Shared by self-registration and invitation claiming so both
   * leave exactly the same records, and never an orphan.
   */
  private async provisionAdmin(
    institutionId: Types.ObjectId,
    username: string,
    passwordHash: string,
  ): Promise<void> {
    await this.settingsModel.create({ institutionId });
    try {
      await this.usersService.createRaw({
        institutionId,
        username,
        passwordHash,
        role: Role.Admin,
        mustChangePassword: false,
      });
    } catch (err) {
      await this.settingsModel.deleteOne({ institutionId }).exec();
      throw err;
    }
  }

  // ---- Personal invitations (SUPER_ADMIN -> institution owner) ----

  private static readonly INVITE_TTL_MS = 14 * 24 * 60 * 60 * 1000;

  private static hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /** Base URL of the public frontend, used for links inside emails. Never from client input. */
  private publicAppUrl(): string {
    const configured =
      this.config.get<string>('PUBLIC_APP_URL') ||
      this.config.get<string>('CORS_ORIGIN')?.split(',')[0];
    if (!configured) {
      // A localhost link in a real email is useless — fail loudly in production.
      if (this.config.get<string>('NODE_ENV') === 'production') {
        throw new AppError(
          'PUBLIC_APP_URL_MISSING',
          'PUBLIC_APP_URL is not configured, so invitation links cannot be built.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return 'http://localhost:5173';
    }
    return configured.trim().replace(/\/$/, '');
  }

  /**
   * POST /platform/institutions/invite — creates the institution in status
   * Invited and emails its owner a personal, single-use, expiring link
   * (`/register?invite=<token>`). Opening it lets them pick their admin
   * username/password and activates *this* institution — not a new one.
   * The link is built server-side from PUBLIC_APP_URL so an email from our
   * server can't be pointed at an arbitrary site.
   */
  async invite(
    dto: InviteInstitutionDto,
  ): Promise<{ institutionId: string; mode: MailMode }> {
    const token = randomBytes(32).toString('base64url');
    const institution = await this.institutionModel.create({
      name: dto.institutionName.trim(),
      status: InstitutionStatus.Invited,
      inviteEmail: dto.email,
      inviteTokenHash: InstitutionsService.hashToken(token),
      inviteExpiresAt: new Date(Date.now() + InstitutionsService.INVITE_TTL_MS),
    });
    try {
      const { mode } = await this.sendInviteEmail(
        dto.email,
        institution.name,
        token,
      );
      return { institutionId: institution._id.toString(), mode };
    } catch (err) {
      // Don't leave an Invited institution nobody was told about.
      await this.institutionModel.deleteOne({ _id: institution._id }).exec();
      throw err;
    }
  }

  /** POST /platform/institutions/:id/resend-invite — fresh token + expiry, same institution. */
  async resendInvite(id: string): Promise<{ mode: MailMode }> {
    const inst = await this.findOrThrow(id);
    if (inst.status !== InstitutionStatus.Invited || !inst.inviteEmail) {
      throw AppError.conflict(
        'Only an institution that is still waiting for its invitation to be used can be re-invited',
        'INVALID_STATE',
      );
    }
    const token = randomBytes(32).toString('base64url');
    // Atomic: only rotate the token while it is still Invited, so a claim that
    // lands in between can't get a fresh token written onto an Active institution.
    const updated = await this.institutionModel
      .findOneAndUpdate(
        { _id: inst._id, status: InstitutionStatus.Invited, isDeleted: false },
        {
          $set: {
            inviteTokenHash: InstitutionsService.hashToken(token),
            inviteExpiresAt: new Date(
              Date.now() + InstitutionsService.INVITE_TTL_MS,
            ),
          },
        },
        { returnDocument: 'after' },
      )
      .exec();
    if (!updated?.inviteEmail) {
      throw AppError.conflict(
        'This invitation was just used and can no longer be re-sent',
        'INVALID_STATE',
      );
    }
    return this.sendInviteEmail(updated.inviteEmail, updated.name, token);
  }

  private sendInviteEmail(
    email: string,
    institutionName: string,
    token: string,
  ) {
    const link = `${this.publicAppUrl()}/register?invite=${token}`;
    const greeting = `שלום,`;
    const text = [
      greeting,
      '',
      `המוסד "${institutionName}" הוזמן להצטרף למערכת תלמידע לניהול מוסדות חינוך.`,
      'כדי להפעיל את המוסד ולבחור שם משתמש וסיסמה למנהל, היכנסו לקישור האישי:',
      link,
      '',
      'הקישור אישי, מיועד לשימוש חד-פעמי ותקף ל-14 ימים. אל תעבירו אותו הלאה.',
    ].join('\n');
    const html = `<div dir="rtl" style="font-family:Arial,sans-serif;line-height:1.6">
<p>${escapeHtml(greeting)}</p>
<p>המוסד <b>${escapeHtml(institutionName)}</b> הוזמן להצטרף למערכת תלמידע לניהול מוסדות חינוך.</p>
<p>כדי להפעיל את המוסד ולבחור שם משתמש וסיסמה למנהל:</p>
<p><a href="${escapeHtml(link)}">לחצו כאן להפעלת המוסד</a></p>
<p style="color:#666">הקישור אישי, מיועד לשימוש חד-פעמי ותקף ל-14 ימים. אל תעבירו אותו הלאה.</p>
</div>`;
    return this.mailService.send({
      to: email,
      subject: `הזמנה להצטרף למערכת תלמידע: ${institutionName}`,
      text,
      html,
    });
  }

  /** GET /institutions/invite/:token — public; tells the form which institution the link is for. */
  async getInvite(token: string): Promise<{ institutionName: string }> {
    const inst = await this.findInviteByToken(token);
    return { institutionName: inst.name };
  }

  /**
   * POST /institutions/invite/:token/claim — public. The owner picks the admin
   * username/password; the invited institution becomes Active (the
   * SUPER_ADMIN already vetted it by inviting it) and the token is burned.
   * The status flip is atomic, so a double submit can't claim it twice.
   */
  async claimInvite(
    token: string,
    dto: ClaimInviteDto,
  ): Promise<{ institutionId: string; status: InstitutionStatus }> {
    const tokenHash = InstitutionsService.hashToken(token);
    const before = await this.institutionModel
      .findOneAndUpdate(
        {
          inviteTokenHash: tokenHash,
          status: InstitutionStatus.Invited,
          inviteExpiresAt: { $gt: new Date() },
          isDeleted: false,
        },
        {
          // The invitation is used up: burn the token and the email together.
          $set: { status: InstitutionStatus.Active, inviteEmail: null },
          $unset: { inviteTokenHash: '', inviteExpiresAt: '' },
        },
        { returnDocument: 'before' },
      )
      .select('+inviteTokenHash')
      .exec();
    if (!before) {
      throw AppError.notFound(
        'This invitation link is invalid or has expired',
        'INVITE_INVALID',
      );
    }

    try {
      await this.provisionAdmin(
        before._id,
        dto.adminUsername,
        await hashPassword(dto.adminPassword),
      );
    } catch (err) {
      // Put the invitation back exactly as it was so they can retry
      // (e.g. after picking a different username).
      await this.institutionModel
        .updateOne(
          { _id: before._id },
          {
            $set: {
              status: InstitutionStatus.Invited,
              inviteTokenHash: before.inviteTokenHash,
              inviteExpiresAt: before.inviteExpiresAt,
              inviteEmail: before.inviteEmail,
            },
          },
        )
        .exec();
      throw err;
    }

    return {
      institutionId: before._id.toString(),
      status: InstitutionStatus.Active,
    };
  }

  private async findInviteByToken(token: string): Promise<InstitutionDocument> {
    const inst = await this.institutionModel
      .findOne({
        inviteTokenHash: InstitutionsService.hashToken(token),
        status: InstitutionStatus.Invited,
        inviteExpiresAt: { $gt: new Date() },
        isDeleted: false,
      })
      .exec();
    if (!inst) {
      throw AppError.notFound(
        'This invitation link is invalid or has expired',
        'INVITE_INVALID',
      );
    }
    return inst;
  }

  /** Raw settings lookup used by other modules (e.g. group-scoped staff access, spec 19). */
  async getSettings(
    institutionId: string,
  ): Promise<InstitutionSettingsDocument> {
    const settings = await this.settingsModel.findOne({ institutionId }).exec();
    if (!settings)
      throw AppError.notFound(
        'Institution settings not found',
        'SETTINGS_NOT_FOUND',
      );
    return settings;
  }

  /** GET /institutions/me — institution + settings. Spec section 69. */
  async getMe(institutionId: string) {
    const institution = await this.institutionModel
      .findOne({ _id: institutionId, isDeleted: false })
      .exec();
    if (!institution)
      throw AppError.notFound('Institution not found', 'INSTITUTION_NOT_FOUND');
    const settings = await this.settingsModel.findOne({ institutionId }).exec();
    return { institution, settings };
  }

  /** PUT /institutions/settings. Spec section 69. */
  async updateSettings(institutionId: string, dto: UpdateSettingsDto) {
    const settings = await this.settingsModel
      .findOneAndUpdate({ institutionId }, { $set: dto }, { new: true })
      .exec();
    if (!settings)
      throw AppError.notFound(
        'Institution settings not found',
        'SETTINGS_NOT_FOUND',
      );
    return settings;
  }

  /** PUT /institutions/contact-person. Replaces the whole contact person. */
  async updateContactPerson(institutionId: string, dto: ContactPersonDto) {
    const institution = await this.institutionModel
      .findOneAndUpdate(
        { _id: institutionId, isDeleted: false },
        { $set: { contactPerson: dto } },
        { new: true, runValidators: true },
      )
      .exec();
    if (!institution)
      throw AppError.notFound('Institution not found', 'INSTITUTION_NOT_FOUND');
    return institution;
  }

  // ---- Platform-level operations (SUPER_ADMIN only). Spec section 69.1. ----

  async listByStatus(
    status: InstitutionStatus | undefined,
    pagination: PaginationQueryDto,
  ): Promise<PaginatedResult<InstitutionDocument>> {
    const { page, limit } = pagination;
    const filter: Record<string, unknown> = { isDeleted: false };
    if (status) filter.status = status;
    const [items, total] = await Promise.all([
      this.institutionModel
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.institutionModel.countDocuments(filter).exec(),
    ]);
    return { items, page, limit, total };
  }

  async approve(id: string): Promise<InstitutionDocument> {
    const inst = await this.getPending(id);
    inst.status = InstitutionStatus.Active;
    await inst.save();
    // TODO(section 69.1): notify the institution's Administrator by email once
    // the Notifications capability exists (deferred, section 103.4).
    this.logger.log(`Institution ${id} approved -> Active`);
    return inst;
  }

  async suspend(id: string): Promise<InstitutionDocument> {
    const inst = await this.getActiveOrSuspended(id);
    inst.status = InstitutionStatus.Suspended;
    await inst.save();
    return inst;
  }

  async reactivate(id: string): Promise<InstitutionDocument> {
    const inst = await this.findOrThrow(id);
    if (inst.status !== InstitutionStatus.Suspended) {
      throw AppError.conflict(
        'Only a suspended institution can be reactivated',
        'INVALID_STATE',
      );
    }
    inst.status = InstitutionStatus.Active;
    await inst.save();
    return inst;
  }

  async reject(id: string): Promise<InstitutionDocument> {
    const inst = await this.getPending(id);
    inst.status = InstitutionStatus.Rejected;
    await inst.save();
    // Mark the pending Administrator user inactive too (no business data exists yet).
    await this.usersService.rejectAllForInstitution(id);
    return inst;
  }

  async delete(id: string): Promise<InstitutionDocument> {
    const inst = await this.findOrThrow(id);
    inst.isDeleted = true;
    inst.deletedAt = new Date();
    inst.status = InstitutionStatus.Suspended;
    await inst.save();

    await this.usersService.softDeleteAllForInstitution(id);

    const tenantCollectionNames = [
      'institution_settings',
      'participants',
      'staff',
      'groups',
      'participant_groups',
      'staff_groups',
      'registration_requests',
      'field_definitions',
      'field_options',
      'messages',
    ] as const;
    for (const collectionName of tenantCollectionNames) {
      await this.connection.collection(collectionName).deleteMany({ institutionId: inst._id });
    }

    this.logger.log(`Institution ${id} soft-deleted`);
    return inst;
  }

  async getDeletePreview(id: string): Promise<{
    institutionName: string;
    linkedUserCount: number;
    users: Array<{ username: string; role: string; status: string }>;
    categories: Array<{ label: string; count: number }>;
  }> {
    const inst = await this.findOrThrow(id);
    const institutionId = inst._id;
    const [linkedUserCount, users] = await Promise.all([
      this.usersService.countActiveForInstitution(id),
      this.usersService.previewForInstitution(id),
    ]);

    const categoryCollections = [
      ['participants', 'משתתפים'],
      ['staff', 'צוות'],
      ['groups', 'קבוצות'],
      ['participant_groups', 'שיוך משתתפים לקבוצות'],
      ['staff_groups', 'שיוך צוות לקבוצות'],
      ['registration_requests', 'בקשות רישום'],
      ['field_definitions', 'שדות מותאמים'],
      ['field_options', 'אפשרויות שדות'],
      ['messages', 'הודעות'],
      ['institution_settings', 'הגדרות מוסד'],
    ] as const;

    const categories = [] as Array<{ label: string; count: number }>;
    for (const [collectionName, label] of categoryCollections) {
      const count = await this.connection.collection(collectionName).countDocuments({ institutionId });
      if (count > 0) categories.push({ label, count });
    }

    return { institutionName: inst.name, linkedUserCount, users, categories };
  }

  private async findOrThrow(id: string): Promise<InstitutionDocument> {
    const inst = await this.institutionModel
      .findOne({ _id: id, isDeleted: false })
      .exec();
    if (!inst)
      throw AppError.notFound('Institution not found', 'INSTITUTION_NOT_FOUND');
    return inst;
  }

  private async getPending(id: string): Promise<InstitutionDocument> {
    const inst = await this.findOrThrow(id);
    if (inst.status !== InstitutionStatus.Pending) {
      throw AppError.conflict(
        'Institution is not in Pending status',
        'INVALID_STATE',
      );
    }
    return inst;
  }

  private async getActiveOrSuspended(id: string): Promise<InstitutionDocument> {
    const inst = await this.findOrThrow(id);
    if (
      inst.status !== InstitutionStatus.Active &&
      inst.status !== InstitutionStatus.Suspended
    ) {
      throw AppError.conflict(
        'Institution must be Active to suspend',
        'INVALID_STATE',
      );
    }
    return inst;
  }
}
