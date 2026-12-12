import { browser } from 'wxt/browser';
import { normalizeDomainInput } from '../core/domain-matcher';
import { isValidActionId, type ActionId } from './actions';
import {
  DEFAULT_SETTINGS,
  type BypassModifier,
  type HudPosition,
  type TrailcastSettings,
  type TriggerButton,
  type WheelSpeed,
} from './defaults';
import { t } from './i18n';

const STORAGE_KEY = 'trailcastSettings';
const VALID_SEQUENCE_RE = /^[UDLR]{1,8}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_HUD_POSITIONS = new Set<HudPosition>(['center', 'top', 'bottom', 'cursor']);
const VALID_BYPASS_MODIFIERS = new Set<BypassModifier>(['shift', 'alt', 'ctrl', 'none']);
const VALID_TRIGGER_BUTTONS = new Set<TriggerButton>(['right', 'middle']);
const VALID_WHEEL_SPEEDS = new Set<WheelSpeed>(['fast', 'normal', 'slow']);

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function clampOpacity(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(1, Math.max(0.2, value));
  return Math.round(clamped * 100) / 100;
}

function sanitizeBindings(
  raw: unknown,
  fallback: Record<string, ActionId>,
): Record<string, ActionId> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...fallback };
  }

  const sanitized: Record<string, ActionId> = {};
  for (const [sequence, actionId] of Object.entries(raw)) {
    if (VALID_SEQUENCE_RE.test(sequence) && isValidActionId(actionId)) {
      sanitized[sequence] = actionId;
    }
  }
  return sanitized;
}

function sanitizeExcludedDomains(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];

  const unique = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeDomainInput(item);
    if (normalized) {
      unique.add(normalized);
    }
  }
  return [...unique];
}

export function sanitizeSettings(raw: unknown): TrailcastSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return structuredClone(DEFAULT_SETTINGS);
  }

  const record = raw as Record<string, unknown>;
  const rawTrail =
    typeof record.trail === 'object' && record.trail !== null
      ? (record.trail as Record<string, unknown>)
      : {};
  const rawSensitivity =
    typeof record.sensitivity === 'object' && record.sensitivity !== null
      ? (record.sensitivity as Record<string, unknown>)
      : {};

  return {
    enabled: typeof record.enabled === 'boolean' ? record.enabled : DEFAULT_SETTINGS.enabled,
    bindings: sanitizeBindings(record.bindings, DEFAULT_SETTINGS.bindings),
    linkBindings: sanitizeBindings(record.linkBindings, DEFAULT_SETTINGS.linkBindings),
    trail: {
      enabled:
        typeof rawTrail.enabled === 'boolean'
          ? rawTrail.enabled
          : DEFAULT_SETTINGS.trail.enabled,
      color:
        typeof rawTrail.color === 'string' && HEX_COLOR_RE.test(rawTrail.color)
          ? rawTrail.color
          : DEFAULT_SETTINGS.trail.color,
      lineWidth: clamp(rawTrail.lineWidth, 1, 12, DEFAULT_SETTINGS.trail.lineWidth),
      opacity: clampOpacity(rawTrail.opacity, DEFAULT_SETTINGS.trail.opacity),
      showHud:
        typeof rawTrail.showHud === 'boolean'
          ? rawTrail.showHud
          : DEFAULT_SETTINGS.trail.showHud,
      hudPosition:
        typeof rawTrail.hudPosition === 'string' &&
        VALID_HUD_POSITIONS.has(rawTrail.hudPosition as HudPosition)
          ? (rawTrail.hudPosition as HudPosition)
          : DEFAULT_SETTINGS.trail.hudPosition,
    },
    sensitivity: {
      minSegmentDistance: clamp(
        rawSensitivity.minSegmentDistance,
        10,
        80,
        DEFAULT_SETTINGS.sensitivity.minSegmentDistance,
      ),
      activationDistance: clamp(
        rawSensitivity.activationDistance,
        4,
        40,
        DEFAULT_SETTINGS.sensitivity.activationDistance,
      ),
    },
    rockerGestures:
      typeof record.rockerGestures === 'boolean'
        ? record.rockerGestures
        : DEFAULT_SETTINGS.rockerGestures,
    triggerButton:
      typeof record.triggerButton === 'string' &&
      VALID_TRIGGER_BUTTONS.has(record.triggerButton as TriggerButton)
        ? (record.triggerButton as TriggerButton)
        : DEFAULT_SETTINGS.triggerButton,
    wheelGestures:
      typeof record.wheelGestures === 'boolean'
        ? record.wheelGestures
        : DEFAULT_SETTINGS.wheelGestures,
    invertWheelDirection:
      typeof record.invertWheelDirection === 'boolean'
        ? record.invertWheelDirection
        : DEFAULT_SETTINGS.invertWheelDirection,
    wheelSpeed:
      typeof record.wheelSpeed === 'string' &&
      VALID_WHEEL_SPEEDS.has(record.wheelSpeed as WheelSpeed)
        ? (record.wheelSpeed as WheelSpeed)
        : DEFAULT_SETTINGS.wheelSpeed,
    bypassModifier:
      typeof record.bypassModifier === 'string' &&
      VALID_BYPASS_MODIFIERS.has(record.bypassModifier as BypassModifier)
        ? (record.bypassModifier as BypassModifier)
        : DEFAULT_SETTINGS.bypassModifier,
    doubleRightClickContextMenu:
      typeof record.doubleRightClickContextMenu === 'boolean'
        ? record.doubleRightClickContextMenu
        : DEFAULT_SETTINGS.doubleRightClickContextMenu,
    protectPinnedTabs:
      typeof record.protectPinnedTabs === 'boolean'
        ? record.protectPinnedTabs
        : DEFAULT_SETTINGS.protectPinnedTabs,
    cancelOnIdle:
      typeof record.cancelOnIdle === 'boolean'
        ? record.cancelOnIdle
        : DEFAULT_SETTINGS.cancelOnIdle,
    excludedDomains: sanitizeExcludedDomains(record.excludedDomains),
  };
}

export function exportSettingsJson(settings: TrailcastSettings): string {
  return JSON.stringify(settings, null, 2);
}

export function parseImportedSettings(
  json: string,
): { ok: true; settings: TrailcastSettings } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: t('errorInvalidJson') };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: t('errorJsonMustBeObject') };
  }

  return { ok: true, settings: sanitizeSettings(parsed) };
}

export async function hasStoredSettings(): Promise<boolean> {
  try {
    const syncData = await browser.storage.sync.get(STORAGE_KEY);
    if (syncData[STORAGE_KEY] !== undefined) return true;
  } catch {
    // Ignore sync error
  }

  try {
    const localData = await browser.storage.local.get(STORAGE_KEY);
    if (localData[STORAGE_KEY] !== undefined) return true;
  } catch {
    // Ignore local error
  }

  return false;
}

export async function loadSettings(): Promise<TrailcastSettings> {
  try {
    const data = await browser.storage.sync.get(STORAGE_KEY);
    if (data[STORAGE_KEY] !== undefined) {
      return sanitizeSettings(data[STORAGE_KEY]);
    }
  } catch {
    // Fallback to local storage when sync is unavailable (e.g. disabled in browser profile)
  }

  try {
    const localData = await browser.storage.local.get(STORAGE_KEY);
    if (localData[STORAGE_KEY] !== undefined) {
      return sanitizeSettings(localData[STORAGE_KEY]);
    }
  } catch {
    // Ignore storage read failure and fall back to defaults
  }

  return structuredClone(DEFAULT_SETTINGS);
}

export async function saveSettings(settings: TrailcastSettings): Promise<TrailcastSettings> {
  const clean = sanitizeSettings(settings);

  try {
    await browser.storage.sync.set({ [STORAGE_KEY]: clean });
  } catch {
    await browser.storage.local.set({ [STORAGE_KEY]: clean });
  }

  return clean;
}

export function subscribeSettings(onChange: (settings: TrailcastSettings) => void): () => void {
  const listener = (
    changes: Record<string, { newValue?: unknown }>,
    areaName: string,
  ): void => {
    if ((areaName === 'sync' || areaName === 'local') && changes[STORAGE_KEY]) {
      onChange(sanitizeSettings(changes[STORAGE_KEY].newValue));
    }
  };

  browser.storage.onChanged.addListener(listener);
  return () => {
    browser.storage.onChanged.removeListener(listener);
  };
}
