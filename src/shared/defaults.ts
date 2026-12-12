import type { ActionId } from './actions';

export type HudPosition = 'center' | 'top' | 'bottom' | 'cursor';
export type BypassModifier = 'shift' | 'alt' | 'ctrl' | 'none';
export type TriggerButton = 'right' | 'middle';

export function formatTriggerButtonLabel(triggerButton: TriggerButton): string {
  return triggerButton === 'middle' ? 'Middle-click' : 'Right-click';
}

export function formatBypassModifierLabel(modifier: BypassModifier): string {
  switch (modifier) {
    case 'shift':
      return 'Shift';
    case 'alt':
      return 'Alt';
    case 'ctrl':
      return 'Ctrl';
    case 'none':
      return 'Off';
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
  bypassModifier: BypassModifier;
  doubleRightClickContextMenu: boolean;
  excludedDomains: string[];
}

export const DEFAULT_BINDINGS: Record<string, ActionId> = {
  U: 'scrollTop',
  D: 'scrollBottom',
  RU: 'newTab',
  DU: 'duplicateTab',
  L: 'historyBack',
  R: 'historyForward',
  DR: 'closeTab',
  LU: 'reopenClosedTab',
  RD: 'reloadTab',
  UL: 'previousTab',
  UR: 'nextTab',
};

export const DEFAULT_LINK_BINDINGS: Record<string, ActionId> = {
  RU: 'openLinkInBackground',
  DU: 'openLinkInForeground',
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
  bypassModifier: 'shift',
  doubleRightClickContextMenu: false,
  excludedDomains: [],
};

export const TRAIL_COLOR_SWATCHES = [
  { name: 'Crimson', value: '#E11D48' },
  { name: 'Sky', value: '#0284C7' },
  { name: 'Emerald', value: '#059669' },
  { name: 'Amber', value: '#D97706' },
  { name: 'Slate', value: '#475569' },
] as const;
