import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ContactPersonPopover } from './ContactPersonPopover';

describe('ContactPersonPopover', () => {
  it('shows the details only after clicking the name', async () => {
    render(
      <ContactPersonPopover
        contact={{
          name: 'דנה כהן',
          role: 'מזכירה',
          phone: '050-0000000',
          email: 'dana@example.com',
        }}
      />,
    );
    expect(screen.queryByText('050-0000000')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'דנה כהן' }));
    expect(screen.getByRole('link', { name: '050-0000000' })).toBeTruthy();
  });
});
