import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type TrailcastSettings } from '@/src/shared/defaults';
import { App } from './App';

const mockTabsQuery = vi.fn();
const mockTabsCreate = vi.fn();
const mockOpenOptionsPage = vi.fn();
const mockUseSettings = vi.fn();

vi.mock('wxt/browser', () => ({
  browser: {
    tabs: {
      query: (...args: unknown[]) => mockTabsQuery(...args),
      create: (...args: unknown[]) => mockTabsCreate(...args),
    },
    runtime: {
      getURL: (path: string) => `chrome-extension://test-id${path}`,
      openOptionsPage: () => mockOpenOptionsPage(),
    },
  },
}));

vi.mock('@/src/hooks/use-settings', () => ({
  useSettings: () => mockUseSettings(),
}));

function makeSettingsState(overrides: Partial<TrailcastSettings> = {}) {
  return {
    settings: { ...structuredClone(DEFAULT_SETTINGS), ...overrides },
    isLoading: false,
    updateSettings: vi.fn().mockResolvedValue(true),
  };
}

describe('Popup App', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockTabsQuery.mockResolvedValue([{ url: 'https://example.com/docs' }]);
    mockTabsCreate.mockResolvedValue({});
    mockOpenOptionsPage.mockResolvedValue(undefined);
    mockUseSettings.mockReturnValue(makeSettingsState());
  });

  it('shows prioritized everyday gestures in the collapsed view without a search box', async () => {
    render(<App />);
    await waitFor(() => expect(mockTabsQuery).toHaveBeenCalledTimes(1));

    const listItems = screen.getAllByRole('listitem');
    expect(listItems).toHaveLength(4);
    expect(listItems.map((el) => el.textContent)).toEqual([
      'Back←',
      'Close Tab↓ →',
      'New Tab→ ↑',
      'Reopen Closed Tab← ↑',
    ]);
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('reveals a scrollable filterable list on Show all and supports filtering by action or sequence', async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(mockTabsQuery).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: /show all \(26\)/i }));

    const list = screen.getByRole('list');
    expect(list).toHaveClass('max-h-40', 'overflow-y-auto');
    expect(screen.getAllByRole('listitem')).toHaveLength(26);

    const searchBox = screen.getByRole('searchbox', { name: 'Filter shortcuts' });
    await user.type(searchBox, 'mute');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('Mute / Unmute Tab')).toBeInTheDocument();

    await user.clear(searchBox);
    await user.type(searchBox, 'dr');
    expect(screen.getByText('Close Tab')).toBeInTheDocument();

    await user.clear(searchBox);
    await user.type(searchBox, 'zzzzz');
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('No matching gestures.');
  });

  it('dims the site and shortcuts cards when Trailcast is globally paused', async () => {
    mockUseSettings.mockReturnValue(makeSettingsState({ enabled: false }));
    render(<App />);
    await waitFor(() => expect(mockTabsQuery).toHaveBeenCalledTimes(1));

    expect(screen.getByTestId('popup-site-card')).toHaveClass('opacity-50');
    expect(screen.getByTestId('popup-shortcuts-card')).toHaveClass('opacity-50');
  });

  it('opens the Gestures tab in Options when clicking Edit on the shortcuts card', async () => {
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(mockTabsQuery).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Edit' }));

    expect(mockTabsCreate).toHaveBeenCalledWith({
      url: 'chrome-extension://test-id/options.html#gestures',
    });
  });
});
