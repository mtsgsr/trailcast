import { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Search, X } from 'lucide-react';
import {
  ACTION_CATALOG,
  formatGestureArrows,
  getActionLabel,
  type ActionCategory,
  type ActionId,
} from '../../shared/actions';
import { formatTriggerButtonLabel, type TrailcastSettings } from '../../shared/defaults';
import { t, type MessageKey } from '../../shared/i18n';
import { GesturePad } from '../GesturePad/GesturePad';
import { GestureTrailIcon } from '../GestureTrailIcon/GestureTrailIcon';

interface GestureTableProps {
  settings: TrailcastSettings;
  onUpdateBindings: (
    bindings: Record<string, ActionId>,
    linkBindings: Record<string, ActionId>,
  ) => void;
}

const CATEGORIES: ReadonlyArray<{ id: 'all' | ActionCategory; labelKey: MessageKey }> = [
  { id: 'all', labelKey: 'category_all' },
  { id: 'navigation', labelKey: 'category_navigation' },
  { id: 'tabs', labelKey: 'category_tabs' },
  { id: 'scroll', labelKey: 'category_scroll' },
  { id: 'links', labelKey: 'category_links' },
  { id: 'windows', labelKey: 'category_windows' },
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function GestureTable({ settings, onUpdateBindings }: GestureTableProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | ActionCategory>('all');
  const [assignedOnly, setAssignedOnly] = useState(false);
  const [editingAction, setEditingAction] = useState<{
    actionId: ActionId;
    isLink: boolean;
  } | null>(null);
  const [draftSequence, setDraftSequence] = useState('');
  const dialogPanelRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!editingAction) return;

    const getFocusable = () =>
      Array.from(dialogPanelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);

    const focusableOnOpen = getFocusable();
    (focusableOnOpen[0] ?? dialogPanelRef.current)?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setEditingAction(null);
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialogPanelRef.current?.focus();
        return;
      }

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === first || !dialogPanelRef.current?.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogPanelRef.current?.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (triggerRef.current?.isConnected) {
        triggerRef.current.focus();
      }
      triggerRef.current = null;
    };
  }, [editingAction]);

  const sequenceForAction = useMemo(() => {
    const map = new Map<ActionId, string>();
    for (const [seq, id] of Object.entries(settings.bindings)) {
      if (!map.has(id)) map.set(id, seq);
    }
    for (const [seq, id] of Object.entries(settings.linkBindings)) {
      if (!map.has(id)) map.set(id, seq);
    }
    return map;
  }, [settings.bindings, settings.linkBindings]);

  const assignedCount = useMemo(
    () => ACTION_CATALOG.filter((action) => sequenceForAction.has(action.id)).length,
    [sequenceForAction],
  );

  const filteredActions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const compactQuery = normalizedQuery.replace(/\s+/g, '');
    return ACTION_CATALOG.filter((action) => {
      if (category !== 'all' && action.category !== category) return false;
      const seq = sequenceForAction.get(action.id);
      if (assignedOnly && !seq) return false;
      if (!normalizedQuery) return true;
      const localizedLabel = getActionLabel(action.id).toLowerCase();
      const localizedCategory = t(`category_${action.category}` as MessageKey).toLowerCase();
      const arrows = seq ? formatGestureArrows(seq) : '';
      const compactArrows = arrows.replace(/\s+/g, '');
      return (
        localizedLabel.includes(normalizedQuery) ||
        localizedCategory.includes(normalizedQuery) ||
        Boolean(
          seq &&
            (seq.toLowerCase().includes(compactQuery) ||
              arrows.includes(normalizedQuery) ||
              compactArrows.includes(compactQuery)),
        )
      );
    });
  }, [assignedOnly, category, query, sequenceForAction]);

  const conflictActionLabel = useMemo(() => {
    if (!editingAction || !draftSequence) return null;
    const pool = editingAction.isLink ? settings.linkBindings : settings.bindings;
    const existingId = pool[draftSequence];
    if (!existingId || existingId === editingAction.actionId) return null;
    return getActionLabel(existingId);
  }, [draftSequence, editingAction, settings.bindings, settings.linkBindings]);

  const openRecorder = (actionId: ActionId, isLink: boolean) => {
    triggerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const current = sequenceForAction.get(actionId) ?? '';
    setEditingAction({ actionId, isLink });
    setDraftSequence(current);
  };

  const handleClearBinding = (actionId: ActionId, isLink: boolean) => {
    const nextBindings = { ...settings.bindings };
    const nextLinkBindings = { ...settings.linkBindings };
    const target = isLink ? nextLinkBindings : nextBindings;
    for (const [seq, id] of Object.entries(target)) {
      if (id === actionId) delete target[seq];
    }
    onUpdateBindings(nextBindings, nextLinkBindings);
  };

  const handleApplySequence = (sequence: string) => {
    if (!editingAction || !sequence) return;
    const nextBindings = { ...settings.bindings };
    const nextLinkBindings = { ...settings.linkBindings };
    const target = editingAction.isLink ? nextLinkBindings : nextBindings;

    for (const [seq, id] of Object.entries(target)) {
      if (id === editingAction.actionId) delete target[seq];
    }
    target[sequence] = editingAction.actionId;

    onUpdateBindings(nextBindings, nextLinkBindings);
    setEditingAction(null);
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {t('gesturesHeading')}
          </h2>
          <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
            {t('gesturesSubtitle', formatTriggerButtonLabel(settings.triggerButton).toLowerCase())}
          </p>
        </div>

        <div className="relative w-full sm:w-60">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label={t('gesturesFilterAria')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('gesturesFilterPlaceholder')}
            className="w-full rounded-md border border-zinc-300 bg-white py-1.5 pr-3 pl-8 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t('gesturesCategoriesAria')}>
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-rose-600 ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                }`}
              >
                {t(cat.labelKey)}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          aria-pressed={assignedOnly}
          onClick={() => setAssignedOnly((prev) => !prev)}
          className={`rounded-md px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-rose-600 ${
            assignedOnly
              ? 'bg-rose-600 text-white'
              : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
          }`}
        >
          {t('gesturesAssignedOnly', String(assignedCount))}
        </button>
      </div>

      <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {filteredActions.length === 0 ? (
          <p role="status" className="px-4 py-8 text-center text-sm text-zinc-500">
            {query.trim() ? t('gesturesNoMatch', query) : t('gesturesNoAssigned')}
          </p>
        ) : (
          <ul role="list" className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {filteredActions.map((action) => {
              const seq = sequenceForAction.get(action.id);
              const isLink = Boolean(action.linkOnly);
              const actionLabel = getActionLabel(action.id);
              return (
                <li
                  key={action.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {actionLabel}
                    </span>
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium capitalize text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      {isLink
                        ? t('badgeLinkOverride')
                        : t(`category_${action.category}` as MessageKey)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {seq ? (
                      <span
                        title={formatGestureArrows(seq)}
                        className="inline-flex h-8 min-w-10 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 px-2 dark:border-zinc-700 dark:bg-zinc-800"
                      >
                        <GestureTrailIcon
                          sequence={seq}
                          color={settings.trail.color}
                          size={22}
                        />
                      </span>
                    ) : (
                      <span className="text-xs text-zinc-400">{t('gesturesUnassigned')}</span>
                    )}

                    <button
                      type="button"
                      onClick={() => openRecorder(action.id, isLink)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-rose-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      {seq ? t('gesturesEdit') : t('gesturesRecord')}
                    </button>

                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center">
                      {seq && (
                        <button
                          type="button"
                          aria-label={t('gesturesClearAria', actionLabel)}
                          onClick={() => handleClearBinding(action.id, isLink)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition hover:bg-zinc-100 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-rose-600 dark:hover:bg-zinc-800 dark:hover:text-rose-400"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editingAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="record-dialog-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setEditingAction(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div
            ref={dialogPanelRef}
            tabIndex={-1}
            className="w-full max-w-md space-y-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-xl focus:outline-none dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div>
              <h3
                id="record-dialog-title"
                className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
              >
                {t('recordModalTitle', getActionLabel(editingAction.actionId))}
              </h3>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {t('recordModalSubtitle')}
              </p>
            </div>

            <GesturePad
              mode="record"
              settings={settings}
              initialSequence={sequenceForAction.get(editingAction.actionId) ?? ''}
              conflictActionLabel={conflictActionLabel}
              onSequenceChange={setDraftSequence}
              onApply={handleApplySequence}
              onCancel={() => setEditingAction(null)}
            />
          </div>
        </div>
      )}
    </section>
  );
}
