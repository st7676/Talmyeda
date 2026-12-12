import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { render } from '@testing-library/react'
import { NotificationProvider } from '../context/NotificationContext'

/** Renders a page/dialog inside the router + notification providers it expects. */
export function renderWithProviders(ui: ReactElement, route = '/') {
  return render(
    <NotificationProvider>
      <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
    </NotificationProvider>,
  )
}
