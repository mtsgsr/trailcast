import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type TrailcastSettings } from '../shared/defaults';
import { useSettings } from './use-settings';

const mockLoadSettings = vi.fn<() => Promise<TrailcastSettings>>();
const mockSaveSettings = vi.fn<(next: TrailcastSettings) => Promise<TrailcastSettings>>();
const mockSubscribeSettings = vi.fn<(onChange: (next: TrailcastSettings) => void) => () => void>();

vi.mock('../shared/storage', () => ({
  loadSettings: () => mockLoadSettings(),
  saveSettings: (next: TrailcastSettings) => mockSaveSettings(next),
  subscribeSettings: (onChange: (next: TrailcastSettings) => void) =>
    mockSubscribeSettings(onChange),
}));

function TestHarness() {
  const { settings, justSaved, updateSettings } = useSettings();

  return (
    <div>
      <span data-testid="hud-pos">{settings.trail.hudPosition}</span>
      <span data-testid="line-width">{settings.trail.lineWidth}</span>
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
        onClick={() =>
          void updateSettings((prev) => ({
            ...prev,
            trail: { ...prev.trail, hudPosition: 'bottom' },
          }))
        }
      >
        Set Bottom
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
      <button
        type="button"
        onClick={() =>
          void updateSettings(
            (prev) => ({
              ...prev,
              trail: { ...prev.trail, lineWidth: prev.trail.lineWidth + 1 },
            }),
            { debounceMs: 180 },
          )
        }
      >
        Bump Width Debounced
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

  afterEach(() => {
    vi.useRealTimers();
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

  it('ignores out-of-order save completions so older writes do not revert newer state', async () => {
    const user = userEvent.setup();
    let resolveFirst!: (value: TrailcastSettings) => void;
    let resolveSecond!: (value: TrailcastSettings) => void;

    mockSaveSettings
      .mockImplementationOnce(
        () =>
          new Promise<TrailcastSettings>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<TrailcastSettings>((resolve) => {
            resolveSecond = resolve;
          }),
      );

    render(<TestHarness />);
    await waitFor(() => expect(mockLoadSettings).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Set Top' }));
    await user.click(screen.getByRole('button', { name: 'Set Bottom' }));

    const firstResult = structuredClone(DEFAULT_SETTINGS);
    firstResult.trail.hudPosition = 'top';
    const secondResult = structuredClone(DEFAULT_SETTINGS);
    secondResult.trail.hudPosition = 'bottom';

    await act(async () => {
      resolveSecond(secondResult);
    });
    await act(async () => {
      resolveFirst(firstResult);
    });

    expect(screen.getByTestId('hud-pos')).toHaveTextContent('bottom');
  });

  it('coalesces rapid debounced updates into one storage write with the latest value', async () => {
    vi.useFakeTimers();
    render(<TestHarness />);

    await act(async () => {
      await Promise.resolve();
    });

    const bumpBtn = screen.getByRole('button', { name: 'Bump Width Debounced' });
    await act(async () => {
      bumpBtn.click();
      bumpBtn.click();
      bumpBtn.click();
    });

    expect(screen.getByTestId('line-width')).toHaveTextContent('7');
    expect(mockSaveSettings).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(180);
      await Promise.resolve();
    });

    expect(mockSaveSettings).toHaveBeenCalledTimes(1);
    expect(mockSaveSettings.mock.calls[0]?.[0].trail.lineWidth).toBe(7);
  });

  it('ignores external storage echoes while a debounced local slider change is pending', async () => {
    vi.useFakeTimers();
    let subscribedCallback: ((next: TrailcastSettings) => void) | undefined;
    mockSubscribeSettings.mockImplementation((cb) => {
      subscribedCallback = cb;
      return () => {};
    });

    render(<TestHarness />);
    await act(async () => {
      await Promise.resolve();
    });

    const bumpBtn = screen.getByRole('button', { name: 'Bump Width Debounced' });
    await act(async () => {
      bumpBtn.click();
      bumpBtn.click();
    });
    expect(screen.getByTestId('line-width')).toHaveTextContent('6');

    const staleEcho = structuredClone(DEFAULT_SETTINGS);
    staleEcho.trail.lineWidth = 4;
    await act(async () => {
      subscribedCallback?.(staleEcho);
    });
    expect(screen.getByTestId('line-width')).toHaveTextContent('6');

    await act(async () => {
      vi.advanceTimersByTime(180);
      await Promise.resolve();
    });
    expect(mockSaveSettings).toHaveBeenCalledTimes(1);
    expect(mockSaveSettings.mock.calls[0]?.[0].trail.lineWidth).toBe(6);
  });
});
