import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../test/render'
import { RegistrationRequestsPage } from './RegistrationRequestsPage'
import { registrationRequestsApi } from '../api/endpoints'
import type { RegistrationRequest } from '../types'
import { FieldEntityType, RegistrationRequestStatus } from '../types'

vi.mock('../api/endpoints', () => ({
  registrationRequestsApi: { list: vi.fn(), approve: vi.fn(), reject: vi.fn() },
}))
vi.mock('../hooks/useFieldDefinitions', () => ({
  useFieldDefinitions: () => ({ fields: [] }),
}))
const api = vi.mocked(registrationRequestsApi)

function makeRequest(entityType: FieldEntityType): RegistrationRequest {
  return {
    _id: 'req1',
    institutionId: 'inst1',
    status: RegistrationRequestStatus.Pending,
    entityType,
    possibleDuplicate: false,
    requestedData: { firstName: 'נועה', lastName: 'לוי', customFields: [] },
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
  }
}

const approveResult = {
  requestId: 'req1',
  entityType: FieldEntityType.Participant,
  username: 'נועה לוי',
  tempPassword: 'נועהלוי',
  droppedFields: [] as string[],
}

async function openApproveDialog(requested: FieldEntityType) {
  api.list.mockResolvedValue({
    items: [makeRequest(requested)],
    page: 1,
    limit: 20,
    total: 1,
  })
  const user = userEvent.setup()
  renderWithProviders(<RegistrationRequestsPage />)
  // The row's approve button (the dialog's confirm button has the same text, so open first).
  await user.click(await screen.findByRole('button', { name: 'אישור' }))
  const dialog = await screen.findByRole('dialog')
  return { user, dialog }
}

describe('RegistrationRequestsPage — approving with a role override', () => {
  beforeEach(() => {
    api.approve.mockResolvedValue(approveResult)
  })

  it('defaults the role to what the request asked for (student)', async () => {
    const { dialog } = await openApproveDialog(FieldEntityType.Participant)
    expect(within(dialog).getByRole('button', { name: 'תלמיד/ה' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(within(dialog).getByRole('button', { name: 'איש/אשת צוות' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    expect(within(dialog).queryByText(/ביקש\/ה להירשם בתור/)).not.toBeInTheDocument()
  })

  it('defaults to staff when the request came through the staff link', async () => {
    const { dialog } = await openApproveDialog(FieldEntityType.Staff)
    expect(within(dialog).getByRole('button', { name: 'איש/אשת צוות' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('approves with the requested role when the admin does not change it', async () => {
    const { user, dialog } = await openApproveDialog(FieldEntityType.Participant)
    await user.click(within(dialog).getByRole('button', { name: 'אישור' }))
    await waitFor(() =>
      expect(api.approve).toHaveBeenCalledWith('req1', true, FieldEntityType.Participant),
    )
  })

  it('lets the admin override the role, warns about uncopied fields, and sends the override', async () => {
    const { user, dialog } = await openApproveDialog(FieldEntityType.Participant)

    await user.click(within(dialog).getByRole('button', { name: 'איש/אשת צוות' }))
    expect(within(dialog).getByText(/ביקש\/ה להירשם בתור תלמיד\/ה/)).toBeInTheDocument()

    api.approve.mockResolvedValue({
      ...approveResult,
      entityType: FieldEntityType.Staff,
      droppedFields: ['כיתה', 'שנתון'],
    })
    await user.click(within(dialog).getByRole('button', { name: 'אישור' }))

    await waitFor(() =>
      expect(api.approve).toHaveBeenCalledWith('req1', true, FieldEntityType.Staff),
    )
    // The admin is told which submitted fields didn't exist for staff and were not copied.
    expect(await screen.findByText(/כיתה, שנתון/)).toBeInTheDocument()
  })

  it('does not warn when every field was copied', async () => {
    const { user, dialog } = await openApproveDialog(FieldEntityType.Participant)
    await user.click(within(dialog).getByRole('button', { name: 'אישור' }))
    await waitFor(() => expect(api.approve).toHaveBeenCalled())
    expect(screen.queryByText(/השדות הבאים לא הועתקו/)).not.toBeInTheDocument()
  })
})
