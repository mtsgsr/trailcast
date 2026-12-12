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

    expect(screen.getByText('Pin / Unpin Tab')).toBeInTheDocument();
    const assignedChip = screen.getByRole('button', { name: /assigned \(17\)/i });
    expect(assignedChip).toHaveAttribute('aria-pressed', 'false');

    await user.click(assignedChip);
    expect(assignedChip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Pin / Unpin Tab')).not.toBeInTheDocument();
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
});
