/**
 * Copies text to the system clipboard, falling back to a temporary off-screen
 * textarea + execCommand('copy') when navigator.clipboard is unavailable or blocked.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (!document.body) return false;

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
  document.body.appendChild(textarea);

  try {
    textarea.focus();
    textarea.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

export function formatMarkdownLink(title: string, url: string): string {
  const safeTitle = title.trim().replace(/[[\]]/g, (bracket) => `\\${bracket}`);
  return `[${safeTitle || url}](${url})`;
}
