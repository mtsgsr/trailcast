import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../shared/defaults';
import { BackupPanel } from './BackupPanel';

describe('BackupPanel', () => {
  it('resets gesture bindings only when confirmed', async () => {
    const user = userEvent.setup();
    const onReset = vi.fn().mockResolvedValue(undefined);
    const onResetBindings = vi.fn().mockResolvedValue(undefined);

    render(
      <BackupPanel
        settings={DEFAULT_SETTINGS}
        onImport={vi.fn().mockResolvedValue(undefined)}
        onReset={onReset}
        onResetBindings={onResetBindings}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Reset Gestures Only' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Gesture Reset' }));

    expect(onResetBindings).toHaveBeenCalledTimes(1);
    expect(onReset).not.toHaveBeenCalled();
    expect(screen.getByText('Restored default gesture bindings.')).toBeInTheDocument();
  });

  it('resets all settings when confirmed', async () => {
    const user = userEvent.setup();
    const onReset = vi.fn().mockResolvedValue(undefined);
    const onResetBindings = vi.fn().mockResolvedValue(undefined);

    render(
      <BackupPanel
        settings={DEFAULT_SETTINGS}
        onImport={vi.fn().mockResolvedValue(undefined)}
        onReset={onReset}
        onResetBindings={onResetBindings}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Reset All Settings' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Reset' }));

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(onResetBindings).not.toHaveBeenCalled();
    expect(screen.getByText('Restored default settings.')).toBeInTheDocument();
  });
});
