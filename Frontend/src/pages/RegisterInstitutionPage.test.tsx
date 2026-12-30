import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../test/render'
import { RegisterInstitutionPage } from './RegisterInstitutionPage'
import { institutionsApi } from '../api/endpoints'

vi.mock('../api/endpoints', () => ({
  institutionsApi: {
    register: vi.fn(),
    getInvite: vi.fn(),
    claimInvite: vi.fn(),
  },
}))

const api = vi.mocked(institutionsApi)

async function fillAdminFields(user: ReturnType<typeof userEvent.setup>, password = 'longenough1') {
  await user.type(screen.getByLabelText(/שם משתמש למנהל/), 'the-admin')
  await user.type(screen.getByLabelText(/^סיסמה/), password)
  await user.type(screen.getByLabelText(/אימות סיסמה/), password)
}

function fillContactFields() {
  fireEvent.change(screen.getByLabelText(/שם איש הקשר/), {
    target: { value: 'דנה כהן' },
  })
  fireEvent.change(screen.getByLabelText(/תפקיד איש הקשר/), {
    target: { value: 'מנהלת' },
  })
  fireEvent.change(screen.getByLabelText(/טלפון איש הקשר/), {
    target: { value: '050-0000000' },
  })
  fireEvent.change(screen.getByLabelText(/דוא"ל איש הקשר/), {
    target: { value: 'dana@example.com' },
  })
}

describe('RegisterInstitutionPage — open registration (/register)', () => {
  beforeEach(() => {
    api.register.mockResolvedValue({})
  })

  it('submits name + admin credentials with an empty honeypot', async () => {
    const user = userEvent.setup()
    renderWithProviders(<RegisterInstitutionPage />, '/register')

    await user.type(screen.getByLabelText(/שם המוסד/), 'בית ספר')
    fillContactFields()
    await fillAdminFields(user)
    await user.click(screen.getByRole('button', { name: 'רישום מוסד' }))

    await waitFor(() =>
      expect(api.register).toHaveBeenCalledWith(
        'בית ספר',
        'the-admin',
        'longenough1',
        {
          name: 'דנה כהן',
          role: 'מנהלת',
          phone: '050-0000000',
          email: 'dana@example.com',
        },
        '',
      ),
    )
    expect(await screen.findByText('הבקשה נשלחה בהצלחה')).toBeInTheDocument()
    expect(api.getInvite).not.toHaveBeenCalled()
  })

  it('rejects a password shorter than 8 characters without calling the API', async () => {
    const user = userEvent.setup()
    renderWithProviders(<RegisterInstitutionPage />, '/register')

    await user.type(screen.getByLabelText(/שם המוסד/), 'X')
    fillContactFields()
    await fillAdminFields(user, 'short')
    await user.click(screen.getByRole('button', { name: 'רישום מוסד' }))

    expect(await screen.findByText('הסיסמה חייבת לכלול לפחות 8 תווים')).toBeInTheDocument()
    expect(api.register).not.toHaveBeenCalled()
  })

  it('rejects mismatching confirmation without calling the API', async () => {
    const user = userEvent.setup()
    renderWithProviders(<RegisterInstitutionPage />, '/register')

    await user.type(screen.getByLabelText(/שם המוסד/), 'X')
    fillContactFields()
    await user.type(screen.getByLabelText(/שם משתמש למנהל/), 'a')
    await user.type(screen.getByLabelText(/^סיסמה/), 'longenough1')
    await user.type(screen.getByLabelText(/אימות סיסמה/), 'different123')
    await user.click(screen.getByRole('button', { name: 'רישום מוסד' }))

    expect(await screen.findByText('אימות הסיסמה אינו תואם')).toBeInTheDocument()
    expect(api.register).not.toHaveBeenCalled()
  })

  it('requires complete contact details before submitting registration', async () => {
    const user = userEvent.setup()
    renderWithProviders(<RegisterInstitutionPage />, '/register')

    await user.type(screen.getByLabelText(/שם המוסד/), 'בית ספר')
    await fillAdminFields(user)
    await user.click(screen.getByRole('button', { name: 'רישום מוסד' }))

    expect(api.register).not.toHaveBeenCalled()
  })

  it('has a hidden honeypot field that is forwarded when a bot fills it', async () => {
    const user = userEvent.setup()
    const { container } = renderWithProviders(<RegisterInstitutionPage />, '/register')

    const honeypot = container.querySelector<HTMLInputElement>('input[name="website"]')
    expect(honeypot).not.toBeNull()
    expect(honeypot).toHaveAttribute('tabindex', '-1')
    expect(honeypot?.closest('[aria-hidden="true"]')).not.toBeNull()

    await user.type(screen.getByLabelText(/שם המוסד/), 'Spam Inc')
    fillContactFields()
    await fillAdminFields(user)
    fireEvent.change(honeypot as HTMLInputElement, { target: { value: 'http://spam.example' } })
    await user.click(screen.getByRole('button', { name: 'רישום מוסד' }))

    await waitFor(() =>
      expect(api.register).toHaveBeenCalledWith(
        'Spam Inc',
        'the-admin',
        'longenough1',
        {
          name: 'דנה כהן',
          role: 'מנהלת',
          phone: '050-0000000',
          email: 'dana@example.com',
        },
        'http://spam.example',
      ),
    )
  })
})

describe('RegisterInstitutionPage — personal invitation (/register?invite=…)', () => {
  it('shows the invited institution locked, and claims it with the token', async () => {
    const user = userEvent.setup()
    api.getInvite.mockResolvedValue({ institutionName: 'גימנסיה ירושלים' })
    api.claimInvite.mockResolvedValue({})
    renderWithProviders(<RegisterInstitutionPage />, '/register?invite=tok123')

    const nameField = await screen.findByLabelText('שם המוסד')
    expect(nameField).toBeDisabled()
    expect(nameField).toHaveValue('גימנסיה ירושלים')
    expect(api.getInvite).toHaveBeenCalledWith('tok123')

    await fillAdminFields(user)
    await user.click(screen.getByRole('button', { name: 'הפעלת המוסד' }))

    await waitFor(() =>
      expect(api.claimInvite).toHaveBeenCalledWith('tok123', 'the-admin', 'longenough1'),
    )
    expect(await screen.findByText('המוסד הופעל')).toBeInTheDocument()
    expect(api.register).not.toHaveBeenCalled()
  })

  it('has no honeypot in invitation mode (the token is the proof)', async () => {
    api.getInvite.mockResolvedValue({ institutionName: 'X' })
    const { container } = renderWithProviders(<RegisterInstitutionPage />, '/register?invite=t')
    await screen.findByLabelText('שם המוסד')
    expect(container.querySelector('input[name="website"]')).toBeNull()
  })

  it('shows an error and no form when the link is invalid or expired', async () => {
    api.getInvite.mockRejectedValue(new Error('404'))
    renderWithProviders(<RegisterInstitutionPage />, '/register?invite=bad')

    expect(await screen.findByText(/הקישור אינו תקף או שפג תוקפו/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/שם משתמש למנהל/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /למסך ההתחברות/ })).toHaveAttribute('href', '/login')
  })
})
