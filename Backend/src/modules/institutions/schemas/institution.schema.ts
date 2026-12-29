import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { InstitutionStatus } from '../../../common/enums';
import { ContactPerson, ContactPersonSchema } from './contact-person.schema';

export type InstitutionDocument = HydratedDocument<Institution>;

/** Tenant organization. Spec sections 6.1, 46. */
@Schema({ timestamps: true, collection: 'institutions' })
export class Institution {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ type: ContactPersonSchema, default: null })
  contactPerson: ContactPerson | null;

  @Prop({
    type: String,
    enum: InstitutionStatus,
    default: InstitutionStatus.Pending,
    index: true,
  })
  status: InstitutionStatus;

  /**
   * Personal invitation (status Invited). Only a SHA-256 hash of the token is
   * stored, and it is never selected by default, so it can't leak through
   * API responses. All three are cleared once the invitation is claimed.
   */
  @Prop({ type: String, default: null, select: false })
  inviteTokenHash: string | null;

  @Prop({ type: Date, default: null })
  inviteExpiresAt: Date | null;

  @Prop({ type: String, default: null })
  inviteEmail: string | null;

  @Prop({ default: false })
  isDeleted: boolean;

  @Prop({ type: Date, default: null })
  deletedAt: Date | null;
}

export const InstitutionSchema = SchemaFactory.createForClass(Institution);
