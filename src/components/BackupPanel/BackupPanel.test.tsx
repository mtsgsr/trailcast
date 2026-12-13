import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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

  it('rejects settings files larger than 1 MB without invoking onImport', async () => {
    const onImport = vi.fn().mockResolvedValue(true);

    render(
      <BackupPanel
        settings={DEFAULT_SETTINGS}
        onImport={onImport}
        onReset={vi.fn().mockResolvedValue(true)}
        onResetBindings={vi.fn().mockResolvedValue(true)}
      />,
    );

    const input = screen.getByLabelText('Import settings JSON file') as HTMLInputElement;
    const oversizedFile = new File(['{}'], 'huge.json', { type: 'application/json' });
    Object.defineProperty(oversizedFile, 'size', { value: 1024 * 1024 + 1 });

    fireEvent.change(input, { target: { files: [oversizedFile] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Settings file is too large (maximum 1 MB).',
      );
    });
    expect(onImport).not.toHaveBeenCalled();
  });

  it('does not show success status when onImport fails to persist', async () => {
    const onImport = vi.fn().mockResolvedValue(false);

    render(
      <BackupPanel
        settings={DEFAULT_SETTINGS}
        onImport={onImport}
        onReset={vi.fn().mockResolvedValue(true)}
        onResetBindings={vi.fn().mockResolvedValue(true)}
      />,
    );

    const input = screen.getByLabelText('Import settings JSON file') as HTMLInputElement;
    const validFile = new File([JSON.stringify(DEFAULT_SETTINGS)], 'settings.json', {
      type: 'application/json',
    });
    if (typeof validFile.text !== 'function') {
      Object.defineProperty(validFile, 'text', {
        value: async () => JSON.stringify(DEFAULT_SETTINGS),
      });
    }

    fireEvent.change(input, { target: { files: [validFile] } });

    await waitFor(() => {
      expect(onImport).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByText('Settings imported and synced.')).not.toBeInTheDocument();
  });
});
