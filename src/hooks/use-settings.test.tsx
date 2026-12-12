import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type TrailcastSettings } from '../shared/defaults';
import { useSettings } from './use-settings';

const mockLoadSettings = vi.fn<() => Promise<TrailcastSettings>>();
const mockSaveSettings = vi.fn<(next: TrailcastSettings) => Promise<TrailcastSettings>>();
const mockSubscribeSettings = vi.fn<() => () => void>();

vi.mock('../shared/storage', () => ({
  loadSettings: () => mockLoadSettings(),
  saveSettings: (next: TrailcastSettings) => mockSaveSettings(next),
  subscribeSettings: () => mockSubscribeSettings(),
}));

function TestHarness() {
  const { settings, justSaved, updateSettings } = useSettings();

  return (
    <div>
      <span data-testid="hud-pos">{settings.trail.hudPosition}</span>
      <span data-testid="saved">{justSaved ? 'yes' : 'no'}</span>
      <button
        type="button"
        onClick={() =>
          void updateSettings((prev) => ({
            ...prev,
            trail: { ...prev.trail, hudPosition: 'top' },
          }))
        }
      >
        Set Top
      </button>
      <button
        type="button"
        onClick={() => {
          void updateSettings((prev) => ({
            ...prev,
            trail: { ...prev.trail, hudPosition: 'top' },
          }));
          void updateSettings((prev) => ({
            ...prev,
            trail: { ...prev.trail, lineWidth: 8 },
          }));
        }}
      >
        Rapid Update
      </button>
    </div>
  );
}

describe('useSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLoadSettings.mockResolvedValue(structuredClone(DEFAULT_SETTINGS));
    mockSaveSettings.mockImplementation(async (next) => structuredClone(next));
    mockSubscribeSettings.mockReturnValue(() => {});
  });

  it('persists updater-function changes to storage and flashes justSaved', async () => {
    const user = userEvent.setup();
    render(<TestHarness />);

    await user.click(screen.getByRole('button', { name: 'Set Top' }));

    await waitFor(() => {
      expect(mockSaveSettings).toHaveBeenCalledTimes(1);
    });
    expect(mockSaveSettings.mock.calls[0]?.[0].trail.hudPosition).toBe('top');
    expect(screen.getByTestId('hud-pos')).toHaveTextContent('top');
    expect(screen.getByTestId('saved')).toHaveTextContent('yes');
  });

  it('preserves both changes on back-to-back updateSettings calls', async () => {
    const user = userEvent.setup();
    render(<TestHarness />);

    await user.click(screen.getByRole('button', { name: 'Rapid Update' }));

    await waitFor(() => {
      expect(mockSaveSettings).toHaveBeenCalledTimes(2);
    });
    const lastSaved = mockSaveSettings.mock.calls[1]?.[0];
    expect(lastSaved?.trail.hudPosition).toBe('top');
    expect(lastSaved?.trail.lineWidth).toBe(8);
  });
});
