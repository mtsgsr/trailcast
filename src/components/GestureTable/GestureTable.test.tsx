import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../shared/defaults';
import { GestureTable } from './GestureTable';

describe('GestureTable', () => {
  it('closes the Record Gesture modal on Escape and on backdrop click', async () => {
    const user = userEvent.setup();

    render(<GestureTable settings={DEFAULT_SETTINGS} onUpdateBindings={vi.fn()} />);

    const editButtons = screen.getAllByRole('button', { name: /edit/i });
    await user.click(editButtons[0]!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(editButtons[0]!);
    const dialog = screen.getByRole('dialog');
    await user.click(dialog);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('filters to assigned gestures and displays the assigned count', async () => {
    const user = userEvent.setup();

    render(<GestureTable settings={DEFAULT_SETTINGS} onUpdateBindings={vi.fn()} />);

    expect(screen.getByText('Zoom In')).toBeInTheDocument();
    const assignedChip = screen.getByRole('button', { name: /assigned \(26\)/i });
    expect(assignedChip).toHaveAttribute('aria-pressed', 'false');

    await user.click(assignedChip);
    expect(assignedChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Zoom In')).not.toBeInTheDocument();
    expect(screen.getByText('Close Tab')).toBeInTheDocument();
  });

  it('matches gestures by raw sequence letters and arrow notation', async () => {
    const user = userEvent.setup();

    render(<GestureTable settings={DEFAULT_SETTINGS} onUpdateBindings={vi.fn()} />);

    const searchInput = screen.getByRole('searchbox');

    for (const sequenceQuery of ['DR', 'dr', '↓ →', '↓→']) {
      await user.clear(searchInput);
      await user.type(searchInput, sequenceQuery);
      expect(screen.getByText('Close Tab')).toBeInTheDocument();
      expect(screen.queryByText('Back')).not.toBeInTheDocument();
    }
  });

  it('shows a dedicated empty message when assigned-only is active with no bindings', async () => {
    const user = userEvent.setup();

    render(
      <GestureTable
        settings={{ ...DEFAULT_SETTINGS, bindings: {}, linkBindings: {} }}
        onUpdateBindings={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /assigned \(0\)/i }));
    expect(screen.getByText('No gestures assigned yet.')).toBeInTheDocument();
    expect(screen.queryByText(/no actions match/i)).not.toBeInTheDocument();
  });

  it('moves focus into the Record Gesture modal on open, traps Tab focus, and restores focus on close', async () => {
    const user = userEvent.setup();

    render(<GestureTable settings={DEFAULT_SETTINGS} onUpdateBindings={vi.fn()} />);

    const editButtons = screen.getAllByRole('button', { name: /edit/i });
    const triggerButton = editButtons[0]!;
    await user.click(triggerButton);

    const dialog = screen.getByRole('dialog');
    expect(dialog.contains(document.activeElement)).toBe(true);

    const focusableButtons = Array.from(
      dialog.querySelectorAll<HTMLButtonElement>('button:not([disabled])'),
    );
    const firstFocusable = focusableButtons[0]!;
    const lastFocusable = focusableButtons[focusableButtons.length - 1]!;

    expect(firstFocusable).toHaveFocus();

    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(lastFocusable).toHaveFocus();

    await user.keyboard('{Tab}');
    expect(firstFocusable).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(triggerButton).toHaveFocus();
  });
});
