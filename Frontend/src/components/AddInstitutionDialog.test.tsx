import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AddInstitutionDialog } from './AddInstitutionDialog'
import { platformApi } from '../api/endpoints'

vi.mock('../api/endpoints', () => ({
  platformApi: { createInstitution: vi.fn() },
}))
const api = vi.mocked(platformApi)

describe('AddInstitutionDialog', () => {
  const onClose = vi.fn()
  const onCreated = vi.fn()

  beforeEach(() => {
    onClose.mockReset()
    onCreated.mockReset()
  })

  async function fill(user: ReturnType<typeof userEvent.setup>, password: string) {
    await user.type(screen.getByLabelText(/שם המוסד/), '  גימנסיה  ')
    fireEvent.change(screen.getByLabelText(/שם איש הקשר/), { target: { value: ' דנה כהן ' } })
    fireEvent.change(screen.getByLabelText(/תפקיד איש הקשר/), { target: { value: ' מנהלת ' } })
    fireEvent.change(screen.getByLabelText(/טלפון איש הקשר/), { target: { value: '050-0000000' } })
    fireEvent.change(screen.getByLabelText(/דוא"ל איש הקשר/), {
      target: { value: 'dana@example.com' },
    })
    await user.type(screen.getByLabelText(/שם משתמש למנהל/), ' admin1 ')
    await user.type(screen.getByLabelText(/סיסמה למנהל/), password)
  }

  it('creates the institution with trimmed names and reports success', async () => {
    const user = userEvent.setup()
    api.createInstitution.mockResolvedValue({ institutionId: 'i1', status: 'Active' })
    render(<AddInstitutionDialog open onClose={onClose} onCreated={onCreated} />)

    await fill(user, 'longenough1')
    await user.click(screen.getByRole('button', { name: 'הוספה' }))

    await waitFor(() =>
      expect(api.createInstitution).toHaveBeenCalledWith(
        'גימנסיה',
        'admin1',
        'longenough1',
        {
          name: 'דנה כהן',
          role: 'מנהלת',
          phone: '050-0000000',
          email: 'dana@example.com',
        },
      ),
    )
    expect(onCreated).toHaveBeenCalledTimes(1)
  })

  it('blocks a password shorter than 8 characters', async () => {
    const user = userEvent.setup()
    render(<AddInstitutionDialog open onClose={onClose} onCreated={onCreated} />)

    await fill(user, 'short')
    await user.click(screen.getByRole('button', { name: 'הוספה' }))

    expect(await screen.findByText('הסיסמה חייבת לכלול לפחות 8 תווים')).toBeInTheDocument()
    expect(api.createInstitution).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('requires contact details before calling the create API', async () => {
    const user = userEvent.setup()
    render(<AddInstitutionDialog open onClose={onClose} onCreated={onCreated} />)

    await user.type(screen.getByLabelText(/שם המוסד/), 'גימנסיה')
    await user.type(screen.getByLabelText(/שם משתמש למנהל/), 'admin')
    await user.type(screen.getByLabelText(/סיסמה למנהל/), 'longenough1')
    await user.click(screen.getByRole('button', { name: 'הוספה' }))

    expect(api.createInstitution).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('shows the server error and stays open', async () => {
    const user = userEvent.setup()
    api.createInstitution.mockRejectedValue(new Error('boom'))
    render(<AddInstitutionDialog open onClose={onClose} onCreated={onCreated} />)

    await fill(user, 'longenough1')
    await user.click(screen.getByRole('button', { name: 'הוספה' }))

    expect(await screen.findByText('Error: boom')).toBeInTheDocument()
    expect(onCreated).not.toHaveBeenCalled()
  })

  it('cancel closes without calling the API', async () => {
    const user = userEvent.setup()
    render(<AddInstitutionDialog open onClose={onClose} onCreated={onCreated} />)
    await user.click(screen.getByRole('button', { name: 'ביטול' }))
    expect(onClose).toHaveBeenCalled()
    expect(api.createInstitution).not.toHaveBeenCalled()
  })
})
