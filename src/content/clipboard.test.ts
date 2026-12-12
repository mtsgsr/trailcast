import { describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard } from './clipboard';

describe('copyTextToClipboard', () => {
  it('writes via navigator.clipboard when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const copied = await copyTextToClipboard('https://example.com/page');

    expect(copied).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://example.com/page');
  });

  it('falls back to execCommand copy and cleans up the temporary textarea', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard blocked'));
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommandMock,
    });

    const copied = await copyTextToClipboard('https://example.com/fallback');

    expect(copied).toBe(true);
    expect(execCommandMock).toHaveBeenCalledWith('copy');
    expect(document.body.querySelectorAll('textarea')).toHaveLength(0);
  });
});
