import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { InviteInstitutionDialog } from './InviteInstitutionDialog'
import { platformApi } from '../api/endpoints'

vi.mock('../api/endpoints', () => ({
  platformApi: { inviteInstitution: vi.fn() },
}))
const api = vi.mocked(platformApi)

describe('InviteInstitutionDialog', () => {
  const onClose = vi.fn()
  const onSent = vi.fn()

  beforeEach(() => {
    onClose.mockReset()
    onSent.mockReset()
  })

  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText(/שם המוסד/), ' גימנסיה ')
    await user.type(screen.getByLabelText(/דוא"ל איש הקשר/), ' owner@example.com ')
    await user.type(screen.getByLabelText(/שם איש הקשר/), 'דנה כהן')
    await user.type(screen.getByLabelText(/תפקיד איש הקשר/), 'מנהלת')
    await user.type(screen.getByLabelText(/טלפון איש הקשר/), '050-0000000')
  }

  it('invites with trimmed name + email and passes the delivery mode on', async () => {
    const user = userEvent.setup()
    api.inviteInstitution.mockResolvedValue({ sent: true, mode: 'smtp', institutionId: 'i1' })
    render(<InviteInstitutionDialog open onClose={onClose} onSent={onSent} />)

    await fill(user)
    await user.click(screen.getByRole('button', { name: 'שליחה' }))

    await waitFor(() =>
      expect(api.inviteInstitution).toHaveBeenCalledWith(
        'owner@example.com',
        'גימנסיה',
        {
          name: 'דנה כהן',
          role: 'מנהלת',
          phone: '050-0000000',
          email: 'owner@example.com',
        },
      ),
    )
    expect(onSent).toHaveBeenCalledWith('smtp')
  })

  it("reports 'log' mode so the page can warn that nothing was delivered", async () => {
    const user = userEvent.setup()
    api.inviteInstitution.mockResolvedValue({ sent: true, mode: 'log', institutionId: 'i1' })
    render(<InviteInstitutionDialog open onClose={onClose} onSent={onSent} />)

    await fill(user)
    await user.click(screen.getByRole('button', { name: 'שליחה' }))

    await waitFor(() => expect(onSent).toHaveBeenCalledWith('log'))
  })

  it('requires institution and contact details (empty form does not call the API)', async () => {
    const user = userEvent.setup()
    render(<InviteInstitutionDialog open onClose={onClose} onSent={onSent} />)
    await user.click(screen.getByRole('button', { name: 'שליחה' }))
    expect(api.inviteInstitution).not.toHaveBeenCalled()
    expect(onSent).not.toHaveBeenCalled()
  })

  it('shows the server error and does not report success', async () => {
    const user = userEvent.setup()
    api.inviteInstitution.mockRejectedValue(new Error('boom'))
    render(<InviteInstitutionDialog open onClose={onClose} onSent={onSent} />)

    await fill(user)
    await user.click(screen.getByRole('button', { name: 'שליחה' }))

    expect(await screen.findByText('Error: boom')).toBeInTheDocument()
    expect(onSent).not.toHaveBeenCalled()
  })
})
