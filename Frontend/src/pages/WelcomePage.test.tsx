import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { renderWithProviders } from '../test/render'
import { WelcomePage } from './WelcomePage'

describe('WelcomePage', () => {
  it('tells students/staff to use the link their institution sent', () => {
    renderWithProviders(<WelcomePage />)
    expect(screen.getByText(/קישור ההרשמה שהמוסד שלכם שלח לכם/)).toBeInTheDocument()
  })

  it('has no input to type or paste into', () => {
    renderWithProviders(<WelcomePage />)
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('does not offer institution registration (that link is shared by the super-admin)', () => {
    renderWithProviders(<WelcomePage />)
    expect(screen.queryByText(/רישום מוסד/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /register/i })).not.toBeInTheDocument()
  })

  it('links back to the login page', () => {
    renderWithProviders(<WelcomePage />)
    expect(screen.getByRole('link', { name: /להתחברות/ })).toHaveAttribute('href', '/login')
  })
})
