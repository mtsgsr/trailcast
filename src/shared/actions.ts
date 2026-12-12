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
  label: string;
  category: ActionCategory;
  linkOnly?: boolean;
}

export const ACTION_CATALOG: readonly ActionDefinition[] = [
  { id: 'historyBack', label: 'Back', category: 'navigation' },
  { id: 'historyForward', label: 'Forward', category: 'navigation' },
  { id: 'reloadTab', label: 'Reload Page', category: 'navigation' },
  { id: 'hardReload', label: 'Hard Reload (Bypass Cache)', category: 'navigation' },
  { id: 'copyUrl', label: 'Copy Page URL', category: 'navigation' },
  { id: 'copyMarkdownLink', label: 'Copy Markdown Link', category: 'navigation' },
  { id: 'goToRoot', label: 'Go to Site Home', category: 'navigation' },
  { id: 'goUpPath', label: 'Go Up One URL Level', category: 'navigation' },
  { id: 'scrollTop', label: 'Scroll to Top', category: 'scroll' },
  { id: 'scrollBottom', label: 'Scroll to Bottom', category: 'scroll' },
  { id: 'scrollPageUp', label: 'Scroll Page Up', category: 'scroll' },
  { id: 'scrollPageDown', label: 'Scroll Page Down', category: 'scroll' },
  { id: 'newTab', label: 'New Tab', category: 'tabs' },
  { id: 'closeTab', label: 'Close Tab', category: 'tabs' },
  { id: 'reopenClosedTab', label: 'Reopen Closed Tab', category: 'tabs' },
  { id: 'duplicateTab', label: 'Duplicate Tab', category: 'tabs' },
  { id: 'previousTab', label: 'Previous Tab', category: 'tabs' },
  { id: 'nextTab', label: 'Next Tab', category: 'tabs' },
  { id: 'lastActiveTab', label: 'Switch to Last Active Tab', category: 'tabs' },
  { id: 'pinTab', label: 'Pin / Unpin Tab', category: 'tabs' },
  { id: 'muteTab', label: 'Mute / Unmute Tab', category: 'tabs' },
  { id: 'closeOtherTabs', label: 'Close Other Tabs', category: 'tabs' },
  { id: 'closeTabsToLeft', label: 'Close Tabs to Left', category: 'tabs' },
  { id: 'closeTabsToRight', label: 'Close Tabs to Right', category: 'tabs' },
  {
    id: 'openLinkInBackground',
    label: 'Open Link in Background Tab',
    category: 'links',
    linkOnly: true,
  },
  {
    id: 'openLinkInForeground',
    label: 'Open Link in Foreground Tab',
    category: 'links',
    linkOnly: true,
  },
  {
    id: 'copyLinkUrl',
    label: 'Copy Link URL',
    category: 'links',
    linkOnly: true,
  },
  { id: 'newWindow', label: 'New Window', category: 'windows' },
  { id: 'newPrivateWindow', label: 'New Private Window', category: 'windows' },
  { id: 'zoomIn', label: 'Zoom In', category: 'navigation' },
  { id: 'zoomOut', label: 'Zoom Out', category: 'navigation' },
  { id: 'zoomReset', label: 'Reset Zoom', category: 'navigation' },
  { id: 'closeWindow', label: 'Close Window', category: 'windows' },
  { id: 'detachTab', label: 'Move Tab to New Window', category: 'windows' },
  { id: 'toggleFullscreen', label: 'Toggle Fullscreen', category: 'windows' },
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
