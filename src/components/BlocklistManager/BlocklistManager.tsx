import { useState, type FormEvent } from 'react';
import { Globe, Plus, Trash2 } from 'lucide-react';
import { normalizeDomainInput } from '../../core/domain-matcher';
import {
  formatBypassModifierLabel,
  formatTriggerButtonLabel,
  type BypassModifier,
  type TriggerButton,
} from '../../shared/defaults';

interface BlocklistManagerProps {
  domains: readonly string[];
  bypassModifier?: BypassModifier;
  triggerButton?: TriggerButton;
  pauseShortcut?: string | null;
  onOpenShortcuts?: () => void;
  onChange: (nextDomains: string[]) => void;
}

export function BlocklistManager({
  domains,
  bypassModifier = 'shift',
  triggerButton = 'right',
  pauseShortcut = 'Alt+Shift+P',
  onOpenShortcuts,
  onChange,
}: BlocklistManagerProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeDomainInput(input);

    if (!normalized) {
      setError('Enter a valid domain such as figma.com or maps.google.com.');
      return;
    }

    if (domains.includes(normalized)) {
      setError(`${normalized} is already excluded.`);
      return;
    }

    setError(null);
    onChange([...domains, normalized]);
    setInput('');
  };

  const handleRemove = (target: string) => {
    onChange(domains.filter((domain) => domain !== target));
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Excluded Sites
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Disable gestures on web apps that use native drag behavior. Subdomains and embedded
          frames are automatically included.{' '}
          {pauseShortcut ? (
            <>
              Press <strong>{pauseShortcut}</strong> on any page to pause or resume Trailcast
              there.
            </>
          ) : (
            <>No pause shortcut is currently assigned in your browser.</>
          )}
          {onOpenShortcuts && (
            <>
              {' '}
              <button
                type="button"
                onClick={onOpenShortcuts}
                className="font-medium text-rose-600 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-rose-600 dark:text-rose-400"
              >
                {pauseShortcut ? 'Change shortcut' : 'Set shortcut'}
              </button>
              .
            </>
          )}
          {bypassModifier !== 'none' && (
            <>
              {' '}
              Or hold{' '}
              <strong>
                {formatBypassModifierLabel(bypassModifier)} +{' '}
                {formatTriggerButtonLabel(triggerButton).toLowerCase()}
              </strong>{' '}
              to bypass gestures once without excluding the site.
            </>
          )}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
        <div className="flex-1">
          <label htmlFor="exclude-domain-input" className="sr-only">
            Exclude domain
          </label>
          <input
            id="exclude-domain-input"
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (error) setError(null);
            }}
            placeholder="figma.com"
            className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-rose-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Site
        </button>
      </form>

      {error && (
        <p role="alert" className="text-sm font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      {domains.length === 0 ? (
        <div
          role="status"
          className="rounded-lg border border-dashed border-zinc-300 px-4 py-8 text-center dark:border-zinc-700"
        >
          <Globe className="mx-auto h-7 w-7 text-zinc-400" aria-hidden="true" />
          <h3 className="mt-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
            No excluded sites
          </h3>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Add a domain above (for example, figma.com) whenever you want native right-click
            drag behavior untouched.
          </p>
        </div>
      ) : (
        <ul
          role="list"
          className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900"
        >
          {domains.map((domain) => (
            <li key={domain} className="flex items-center justify-between px-4 py-2.5">
              <span className="font-mono text-sm text-zinc-800 dark:text-zinc-200">
                {domain}
              </span>
              <button
                type="button"
                aria-label={`Remove ${domain}`}
                onClick={() => handleRemove(domain)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-rose-600 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
