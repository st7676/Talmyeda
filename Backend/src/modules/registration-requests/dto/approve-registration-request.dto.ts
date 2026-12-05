import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { FieldEntityType } from '../../../common/enums';

/**
 * Spec section 15: a User is created "if institution settings require it".
 * For participantUserMode = 'always' a User is always created; for 'never'
 * one is never created. For 'optional' the spec doesn't say who decides —
 * documented open decision: the approving Administrator decides per request
 * via this flag (default false, i.e. no login unless explicitly requested).
 */
export class ApproveRegistrationRequestDto {
  @IsOptional()
  @IsBoolean()
  createUser?: boolean;

  /**
   * Lets the approving Administrator decide whether the person is a
   * Participant or Staff member, overriding what the request asked for
   * (which came from whichever join link they used). Omit to keep the
   * requested type. Role/permissions follow the approved type.
   */
  @IsOptional()
  @IsIn([FieldEntityType.Participant, FieldEntityType.Staff])
  entityType?: FieldEntityType.Participant | FieldEntityType.Staff;
}
