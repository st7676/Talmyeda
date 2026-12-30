import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PasswordField } from './PasswordField';

describe('PasswordField', () => {
  it('toggles visibility without changing the value', async () => {
    const user = userEvent.setup();
    render(<PasswordField label="סיסמה" />);
    const input = screen.getByLabelText('סיסמה');

    await user.type(input, 'secret123');
    expect(input).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'הצגת התווים' }));
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveValue('secret123');

    await user.click(screen.getByRole('button', { name: 'הסתרת התווים' }));
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveValue('secret123');
  });

  it('keeps visibility independent and the eye button does not submit the form', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        <PasswordField label="סיסמה נוכחית" />
        <PasswordField label="סיסמה חדשה" />
        <button type="submit">שליחה</button>
      </form>,
    );
    const currentPassword = screen.getByLabelText('סיסמה נוכחית');
    const newPassword = screen.getByLabelText('סיסמה חדשה');

    await user.type(currentPassword, 'current123');
    await user.click(screen.getAllByRole('button', { name: 'הצגת התווים' })[0]!);

    expect(currentPassword).toHaveAttribute('type', 'text');
    expect(newPassword).toHaveAttribute('type', 'password');
    expect(onSubmit).not.toHaveBeenCalled();
    expect(currentPassword).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});
