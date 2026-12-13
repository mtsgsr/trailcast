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

function readRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function readEnum<T extends string>(
  value: unknown,
  allowed: ReadonlySet<T>,
  fallback: T,
): T {
  return typeof value === 'string' && allowed.has(value as T) ? (value as T) : fallback;
}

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
  const rawTrail = readRecord(record.trail);
  const rawSensitivity = readRecord(record.sensitivity);

  return {
    enabled: readBoolean(record.enabled, DEFAULT_SETTINGS.enabled),
    bindings: sanitizeBindings(record.bindings, DEFAULT_SETTINGS.bindings),
    linkBindings: sanitizeBindings(record.linkBindings, DEFAULT_SETTINGS.linkBindings),
    trail: {
      enabled: readBoolean(rawTrail.enabled, DEFAULT_SETTINGS.trail.enabled),
      color:
        typeof rawTrail.color === 'string' && HEX_COLOR_RE.test(rawTrail.color)
          ? rawTrail.color
          : DEFAULT_SETTINGS.trail.color,
      lineWidth: clamp(rawTrail.lineWidth, 1, 12, DEFAULT_SETTINGS.trail.lineWidth),
      opacity: clampOpacity(rawTrail.opacity, DEFAULT_SETTINGS.trail.opacity),
      showHud: readBoolean(rawTrail.showHud, DEFAULT_SETTINGS.trail.showHud),
      hudPosition: readEnum(
        rawTrail.hudPosition,
        VALID_HUD_POSITIONS,
        DEFAULT_SETTINGS.trail.hudPosition,
      ),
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
    rockerGestures: readBoolean(record.rockerGestures, DEFAULT_SETTINGS.rockerGestures),
    triggerButton: readEnum(
      record.triggerButton,
      VALID_TRIGGER_BUTTONS,
      DEFAULT_SETTINGS.triggerButton,
    ),
    wheelGestures: readBoolean(record.wheelGestures, DEFAULT_SETTINGS.wheelGestures),
    invertWheelDirection: readBoolean(
      record.invertWheelDirection,
      DEFAULT_SETTINGS.invertWheelDirection,
    ),
    wheelSpeed: readEnum(record.wheelSpeed, VALID_WHEEL_SPEEDS, DEFAULT_SETTINGS.wheelSpeed),
    bypassModifier: readEnum(
      record.bypassModifier,
      VALID_BYPASS_MODIFIERS,
      DEFAULT_SETTINGS.bypassModifier,
    ),
    doubleRightClickContextMenu: readBoolean(
      record.doubleRightClickContextMenu,
      DEFAULT_SETTINGS.doubleRightClickContextMenu,
    ),
    protectPinnedTabs: readBoolean(
      record.protectPinnedTabs,
      DEFAULT_SETTINGS.protectPinnedTabs,
    ),
    cancelOnIdle: readBoolean(record.cancelOnIdle, DEFAULT_SETTINGS.cancelOnIdle),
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

async function readRawStoredSettings(): Promise<unknown> {
  try {
    const syncData = await browser.storage.sync.get(STORAGE_KEY);
    if (syncData[STORAGE_KEY] !== undefined) {
      return syncData[STORAGE_KEY];
    }
  } catch {
    // Fallback to local storage when sync is unavailable (e.g. disabled in browser profile)
  }

  try {
    const localData = await browser.storage.local.get(STORAGE_KEY);
    return localData[STORAGE_KEY];
  } catch {
    return undefined;
  }
}

export async function hasStoredSettings(): Promise<boolean> {
  return (await readRawStoredSettings()) !== undefined;
}

export async function loadSettings(): Promise<TrailcastSettings> {
  const stored = await readRawStoredSettings();
  return stored !== undefined ? sanitizeSettings(stored) : structuredClone(DEFAULT_SETTINGS);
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
