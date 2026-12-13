import { t, type MessageKey } from './i18n';

export type GestureDirection = 'U' | 'D' | 'L' | 'R';

export type ActionCategory = 'navigation' | 'tabs' | 'scroll' | 'links' | 'windows';

export type ActionId =
  | 'historyBack'
  | 'historyForward'
  | 'reloadTab'
  | 'hardReload'
  | 'scrollTop'
  | 'scrollBottom'
  | 'scrollPageUp'
  | 'scrollPageDown'
  | 'copyUrl'
  | 'copyLinkUrl'
  | 'copyMarkdownLink'
  | 'goToRoot'
  | 'goUpPath'
  | 'newTab'
  | 'closeTab'
  | 'reopenClosedTab'
  | 'duplicateTab'
  | 'previousTab'
  | 'nextTab'
  | 'lastActiveTab'
  | 'pinTab'
  | 'muteTab'
  | 'closeOtherTabs'
  | 'closeTabsToLeft'
  | 'closeTabsToRight'
  | 'detachTab'
  | 'openLinkInBackground'
  | 'openLinkInForeground'
  | 'newWindow'
  | 'newPrivateWindow'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset'
  | 'closeWindow'
  | 'toggleFullscreen';

export interface ActionDefinition {
  id: ActionId;
  category: ActionCategory;
  linkOnly?: boolean;
}

export const ACTION_CATALOG: readonly ActionDefinition[] = [
  { id: 'historyBack', category: 'navigation' },
  { id: 'historyForward', category: 'navigation' },
  { id: 'reloadTab', category: 'navigation' },
  { id: 'hardReload', category: 'navigation' },
  { id: 'copyUrl', category: 'navigation' },
  { id: 'copyMarkdownLink', category: 'navigation' },
  { id: 'goToRoot', category: 'navigation' },
  { id: 'goUpPath', category: 'navigation' },
  { id: 'scrollTop', category: 'scroll' },
  { id: 'scrollBottom', category: 'scroll' },
  { id: 'scrollPageUp', category: 'scroll' },
  { id: 'scrollPageDown', category: 'scroll' },
  { id: 'newTab', category: 'tabs' },
  { id: 'closeTab', category: 'tabs' },
  { id: 'reopenClosedTab', category: 'tabs' },
  { id: 'duplicateTab', category: 'tabs' },
  { id: 'previousTab', category: 'tabs' },
  { id: 'nextTab', category: 'tabs' },
  { id: 'lastActiveTab', category: 'tabs' },
  { id: 'pinTab', category: 'tabs' },
  { id: 'muteTab', category: 'tabs' },
  { id: 'closeOtherTabs', category: 'tabs' },
  { id: 'closeTabsToLeft', category: 'tabs' },
  { id: 'closeTabsToRight', category: 'tabs' },
  {
    id: 'openLinkInBackground',
    category: 'links',
    linkOnly: true,
  },
  {
    id: 'openLinkInForeground',
    category: 'links',
    linkOnly: true,
  },
  {
    id: 'copyLinkUrl',
    category: 'links',
    linkOnly: true,
  },
  { id: 'newWindow', category: 'windows' },
  { id: 'newPrivateWindow', category: 'windows' },
  { id: 'zoomIn', category: 'navigation' },
  { id: 'zoomOut', category: 'navigation' },
  { id: 'zoomReset', category: 'navigation' },
  { id: 'closeWindow', category: 'windows' },
  { id: 'detachTab', category: 'windows' },
  { id: 'toggleFullscreen', category: 'windows' },
] as const;

const ACTION_MAP: ReadonlyMap<ActionId, ActionDefinition> = new Map(
  ACTION_CATALOG.map((action) => [action.id, action]),
);

export function isValidActionId(value: unknown): value is ActionId {
  return typeof value === 'string' && ACTION_MAP.has(value as ActionId);
}

export function getActionDefinition(id: ActionId): ActionDefinition {
  const def = ACTION_MAP.get(id);
  if (!def) {
    throw new Error(`Unknown action ID: ${id}`);
  }
  return def;
}

export function getActionLabel(id: ActionId): string {
  getActionDefinition(id);
  return t(`action_${id}` as MessageKey);
}

export function formatActionHudLabel(actionId: ActionId, linkHost?: string): string {
  const def = getActionDefinition(actionId);
  const label = getActionLabel(actionId);
  if (def.linkOnly && linkHost) {
    return `${label} · ${linkHost}`;
  }
  return label;
}

const DIRECTION_ARROWS: Record<GestureDirection, string> = {
  U: '↑',
  D: '↓',
  L: '←',
  R: '→',
};

export function formatGestureArrows(sequence: string): string {
  if (!sequence) return '';
  return sequence
    .split('')
    .map((char) => DIRECTION_ARROWS[char as GestureDirection] ?? char)
    .join(' ');
}

export interface BoundShortcutItem {
  id: ActionId;
  sequence: string;
  label: string;
  arrows: string;
  isLink: boolean;
}

export function getBoundShortcuts(
  bindings: Record<string, ActionId>,
  linkBindings: Record<string, ActionId>,
): BoundShortcutItem[] {
  const collectFromPool = (pool: Record<string, ActionId>, isLink: boolean): BoundShortcutItem[] => {
    const seqByAction = new Map<ActionId, string>();
    for (const [seq, id] of Object.entries(pool)) {
      if (!seqByAction.has(id)) seqByAction.set(id, seq);
    }

    return ACTION_CATALOG.flatMap((action) => {
      const seq = seqByAction.get(action.id);
      return seq
        ? [
            {
              id: action.id,
              sequence: seq,
              label: getActionLabel(action.id),
              arrows: formatGestureArrows(seq),
              isLink,
            },
          ]
        : [];
    });
  };

  return [...collectFromPool(bindings, false), ...collectFromPool(linkBindings, true)];
}

const PREVIEW_PRIORITY_IDS: readonly ActionId[] = [
  'historyBack',
  'closeTab',
  'newTab',
  'reopenClosedTab',
];

export function getPreviewShortcuts(
  shortcuts: readonly BoundShortcutItem[],
  limit = 4,
): BoundShortcutItem[] {
  const picked: BoundShortcutItem[] = [];
  const usedKeys = new Set<string>();
  const keyOf = (item: BoundShortcutItem) => `${item.isLink ? 'link' : 'std'}-${item.id}`;

  for (const id of PREVIEW_PRIORITY_IDS) {
    if (picked.length >= limit) break;
    const match = shortcuts.find((item) => !item.isLink && item.id === id);
    if (match) {
      picked.push(match);
      usedKeys.add(keyOf(match));
    }
  }

  for (const item of shortcuts) {
    if (picked.length >= limit) break;
    const key = keyOf(item);
    if (!usedKeys.has(key)) {
      picked.push(item);
      usedKeys.add(key);
    }
  }

  return picked;
}
