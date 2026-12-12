import type { ActionId } from './actions';
import { t } from './i18n';

export type HudPosition = 'center' | 'top' | 'bottom' | 'cursor';
export type BypassModifier = 'shift' | 'alt' | 'ctrl' | 'none';
export type TriggerButton = 'right' | 'middle';
export type WheelSpeed = 'fast' | 'normal' | 'slow';

export const WHEEL_SPEED_PRESETS: Record<
  WheelSpeed,
  { cooldownMs: number; deltaThreshold: number }
> = {
  fast: { cooldownMs: 60, deltaThreshold: 80 },
  normal: { cooldownMs: 110, deltaThreshold: 100 },
  slow: { cooldownMs: 200, deltaThreshold: 150 },
};

export function formatTriggerButtonLabel(triggerButton: TriggerButton): string {
  return triggerButton === 'middle' ? t('triggerMiddle') : t('triggerRight');
}

export function formatBypassModifierLabel(modifier: BypassModifier): string {
  switch (modifier) {
    case 'shift':
      return t('bypassShift');
    case 'alt':
      return t('bypassAlt');
    case 'ctrl':
      return t('bypassCtrl');
    case 'none':
      return t('bypassOff');
  }
}

export interface TrailAppearance {
  enabled: boolean;
  color: string;
  lineWidth: number;
  opacity: number;
  showHud: boolean;
  hudPosition: HudPosition;
}

export interface GestureSensitivity {
  minSegmentDistance: number;
  activationDistance: number;
}

export interface TrailcastSettings {
  enabled: boolean;
  bindings: Record<string, ActionId>;
  linkBindings: Record<string, ActionId>;
  trail: TrailAppearance;
  sensitivity: GestureSensitivity;
  triggerButton: TriggerButton;
  rockerGestures: boolean;
  wheelGestures: boolean;
  invertWheelDirection: boolean;
  wheelSpeed: WheelSpeed;
  bypassModifier: BypassModifier;
  doubleRightClickContextMenu: boolean;
  protectPinnedTabs: boolean;
  cancelOnIdle: boolean;
  excludedDomains: string[];
}

export const DEFAULT_BINDINGS: Record<string, ActionId> = {
  U: 'scrollTop',
  D: 'scrollBottom',
  RU: 'newTab',
  DU: 'duplicateTab',
  DUL: 'pinTab',
  L: 'historyBack',
  R: 'historyForward',
  DR: 'closeTab',
  LU: 'reopenClosedTab',
  RD: 'reloadTab',
  RDL: 'hardReload',
  UL: 'previousTab',
  UR: 'nextTab',
  URD: 'toggleFullscreen',
  DL: 'closeWindow',
  LR: 'lastActiveTab',
  RUL: 'newPrivateWindow',
  RUD: 'detachTab',
  RL: 'muteTab',
  UD: 'copyUrl',
  UDU: 'copyMarkdownLink',
  LD: 'goToRoot',
  LDU: 'goUpPath',
};

export const DEFAULT_LINK_BINDINGS: Record<string, ActionId> = {
  RU: 'openLinkInBackground',
  DU: 'openLinkInForeground',
  UD: 'copyLinkUrl',
};

export const DEFAULT_SETTINGS: TrailcastSettings = {
  enabled: true,
  bindings: { ...DEFAULT_BINDINGS },
  linkBindings: { ...DEFAULT_LINK_BINDINGS },
  trail: {
    enabled: true,
    color: '#E11D48',
    lineWidth: 4,
    opacity: 0.9,
    showHud: true,
    hudPosition: 'center',
  },
  sensitivity: {
    minSegmentDistance: 24,
    activationDistance: 12,
  },
  triggerButton: 'right',
  rockerGestures: false,
  wheelGestures: false,
  invertWheelDirection: false,
  wheelSpeed: 'normal',
  bypassModifier: 'shift',
  doubleRightClickContextMenu: false,
  protectPinnedTabs: true,
  cancelOnIdle: false,
  excludedDomains: [],
};

export const TRAIL_COLOR_SWATCHES = [
  { name: 'Crimson', labelKey: 'colorCrimson', value: '#E11D48' },
  { name: 'Sky', labelKey: 'colorSky', value: '#0284C7' },
  { name: 'Emerald', labelKey: 'colorEmerald', value: '#059669' },
  { name: 'Amber', labelKey: 'colorAmber', value: '#D97706' },
  { name: 'Slate', labelKey: 'colorSlate', value: '#475569' },
] as const;
