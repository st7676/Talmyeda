import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '../test/render'
import { PlatformInstitutionsPage } from './PlatformInstitutionsPage'
import { platformApi } from '../api/endpoints'
import type { Institution } from '../types'
import { InstitutionStatus } from '../types'

vi.mock('../api/endpoints', () => ({
  platformApi: {
    listInstitutions: vi.fn(),
    resendInvite: vi.fn(),
    approve: vi.fn(),
    suspend: vi.fn(),
    reactivate: vi.fn(),
    reject: vi.fn(),
    createInstitution: vi.fn(),
    inviteInstitution: vi.fn(),
  },
}))
const api = vi.mocked(platformApi)

const institution = (over: Partial<Institution>): Institution => ({
  _id: 'i1',
  name: 'מוסד',
  status: InstitutionStatus.Active,
  createdAt: '2026-12-05T10:00:00.000Z',
  updatedAt: '2026-12-05T10:00:00.000Z',
  ...over,
})

function listOf(items: Institution[]) {
  api.listInstitutions.mockResolvedValue({ items, page: 1, limit: 20, total: items.length })
}

describe('PlatformInstitutionsPage', () => {
  beforeEach(() => {
    listOf([])
  })

  it('shows an invited institution with its email, and "resend" only for it', async () => {
    listOf([
      institution({
        _id: 'inv',
        name: 'גימנסיה',
        status: InstitutionStatus.Invited,
        inviteEmail: 'owner@example.com',
      }),
      institution({ _id: 'act', name: 'בית ספר פעיל', status: InstitutionStatus.Active }),
    ])
    renderWithProviders(<PlatformInstitutionsPage />)

    expect(await screen.findByText('owner@example.com')).toBeInTheDocument()
    expect(screen.getByText('הוזמן')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'שליחה חוזרת' })).toHaveLength(1)
    // Active institutions keep their usual action instead.
    expect(screen.getByRole('button', { name: 'השהיה' })).toBeInTheDocument()
  })

  it('shows the institution contact details in a popover', async () => {
    listOf([
      institution({
        contactPerson: {
          name: 'דנה כהן',
          role: 'מזכירה',
          phone: '050-0000000',
          email: 'dana@example.com',
        },
      }),
    ])
    const user = userEvent.setup()
    renderWithProviders(<PlatformInstitutionsPage />)

    await user.click(await screen.findByRole('button', { name: 'דנה כהן' }))

    expect(screen.getByText('תפקיד: מזכירה')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '050-0000000' })).toHaveAttribute(
      'href',
      'tel:050-0000000',
    )
    expect(screen.getByRole('link', { name: 'dana@example.com' })).toHaveAttribute(
      'href',
      'mailto:dana@example.com',
    )
  })

  it('resend calls the API for that institution and warns when SMTP is not configured', async () => {
    listOf([institution({ _id: 'inv', status: InstitutionStatus.Invited, inviteEmail: 'a@b.co' })])
    api.resendInvite.mockResolvedValue({ sent: true, mode: 'log' })
    const user = userEvent.setup()
    renderWithProviders(<PlatformInstitutionsPage />)

    await user.click(await screen.findByRole('button', { name: 'שליחה חוזרת' }))

    await waitFor(() => expect(api.resendInvite).toHaveBeenCalledWith('inv'))
    expect(await screen.findByText(/לא מוגדר לשליחת מיילים \(SMTP\)/)).toBeInTheDocument()
  })

  it('confirms delivery when the server really sent the email', async () => {
    listOf([institution({ _id: 'inv', status: InstitutionStatus.Invited, inviteEmail: 'a@b.co' })])
    api.resendInvite.mockResolvedValue({ sent: true, mode: 'smtp' })
    const user = userEvent.setup()
    renderWithProviders(<PlatformInstitutionsPage />)

    await user.click(await screen.findByRole('button', { name: 'שליחה חוזרת' }))

    expect(await screen.findByText('ההזמנה נשלחה במייל')).toBeInTheDocument()
  })

  it('offers both ways to add an institution', async () => {
    renderWithProviders(<PlatformInstitutionsPage />)
    expect(await screen.findByRole('button', { name: 'הוספת מוסד' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'הזמנת מוסד במייל' })).toBeInTheDocument()
  })
})
