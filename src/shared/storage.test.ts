import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './defaults';
import { exportSettingsJson, parseImportedSettings, sanitizeSettings } from './storage';

describe('sanitizeSettings', () => {
  it('returns defaults when input is null or malformed', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('broken')).toEqual(DEFAULT_SETTINGS);
  });

  it('merges partial settings while clamping numeric values and stripping invalid entries', () => {
    const result = sanitizeSettings({
      enabled: false,
      bindings: {
        DR: 'closeTab',
        BAD: 'notAnAction',
        '123': 'newTab',
      },
      trail: {
        enabled: true,
        color: 'not-a-hex',
        lineWidth: 99,
        showHud: false,
      },
      sensitivity: {
        minSegmentDistance: 2,
        activationDistance: 100,
      },
      excludedDomains: ['https://www.Figma.com/design', 'figma.com', 'invalid domain!'],
    });

    expect(result.enabled).toBe(false);
    expect(result.bindings).toEqual({ DR: 'closeTab' });
    expect(result.trail.color).toBe(DEFAULT_SETTINGS.trail.color);
    expect(result.trail.lineWidth).toBe(12);
    expect(result.trail.showHud).toBe(false);
    expect(result.sensitivity.minSegmentDistance).toBe(10);
    expect(result.sensitivity.activationDistance).toBe(40);
    expect(result.excludedDomains).toEqual(['figma.com']);
    expect(result.trail.hudPosition).toBe('center');
  });

  it('preserves valid hudPosition values and rejects invalid ones', () => {
    expect(sanitizeSettings({ trail: { hudPosition: 'top' } }).trail.hudPosition).toBe('top');
    expect(sanitizeSettings({ trail: { hudPosition: 'bottom' } }).trail.hudPosition).toBe('bottom');
    expect(sanitizeSettings({ trail: { hudPosition: 'cursor' } }).trail.hudPosition).toBe('cursor');
    expect(sanitizeSettings({ trail: { hudPosition: 'left' } }).trail.hudPosition).toBe('center');
  });

  it('clamps trail opacity between 0.2 and 1 and defaults to 0.9', () => {
    expect(sanitizeSettings({}).trail.opacity).toBe(0.9);
    expect(sanitizeSettings({ trail: { opacity: 0.55 } }).trail.opacity).toBe(0.55);
    expect(sanitizeSettings({ trail: { opacity: 0.05 } }).trail.opacity).toBe(0.2);
    expect(sanitizeSettings({ trail: { opacity: 2 } }).trail.opacity).toBe(1);
    expect(sanitizeSettings({ trail: { opacity: 'bad' } }).trail.opacity).toBe(0.9);
  });

  it('preserves wheelGestures boolean and defaults to false', () => {
    expect(sanitizeSettings({}).wheelGestures).toBe(false);
    expect(sanitizeSettings({ wheelGestures: true }).wheelGestures).toBe(true);
  });

  it('preserves invertWheelDirection boolean and defaults to false', () => {
    expect(sanitizeSettings({}).invertWheelDirection).toBe(false);
    expect(sanitizeSettings({ invertWheelDirection: true }).invertWheelDirection).toBe(true);
  });

  it('preserves valid wheelSpeed values and defaults invalid values to normal', () => {
    expect(sanitizeSettings({}).wheelSpeed).toBe('normal');
    expect(sanitizeSettings({ wheelSpeed: 'fast' }).wheelSpeed).toBe('fast');
    expect(sanitizeSettings({ wheelSpeed: 'normal' }).wheelSpeed).toBe('normal');
    expect(sanitizeSettings({ wheelSpeed: 'slow' }).wheelSpeed).toBe('slow');
    expect(sanitizeSettings({ wheelSpeed: 'turbo' }).wheelSpeed).toBe('normal');
    expect(sanitizeSettings({ wheelSpeed: 123 }).wheelSpeed).toBe('normal');
  });

  it('preserves protectPinnedTabs boolean and defaults to true', () => {
    expect(sanitizeSettings({}).protectPinnedTabs).toBe(true);
    expect(sanitizeSettings({ protectPinnedTabs: false }).protectPinnedTabs).toBe(false);
    expect(sanitizeSettings({ protectPinnedTabs: 'yes' }).protectPinnedTabs).toBe(true);
  });

  it('preserves cancelOnIdle boolean and defaults to false', () => {
    expect(sanitizeSettings({}).cancelOnIdle).toBe(false);
    expect(sanitizeSettings({ cancelOnIdle: true }).cancelOnIdle).toBe(true);
    expect(sanitizeSettings({ cancelOnIdle: 1 }).cancelOnIdle).toBe(false);
  });

  it('preserves valid bypassModifier values and defaults to shift', () => {
    expect(sanitizeSettings({}).bypassModifier).toBe('shift');
    expect(sanitizeSettings({ bypassModifier: 'alt' }).bypassModifier).toBe('alt');
    expect(sanitizeSettings({ bypassModifier: 'ctrl' }).bypassModifier).toBe('ctrl');
    expect(sanitizeSettings({ bypassModifier: 'none' }).bypassModifier).toBe('none');
    expect(sanitizeSettings({ bypassModifier: 'meta' }).bypassModifier).toBe('shift');
  });

  it('preserves valid triggerButton values and defaults invalid values to right', () => {
    expect(sanitizeSettings({}).triggerButton).toBe('right');
    expect(sanitizeSettings({ triggerButton: 'middle' }).triggerButton).toBe('middle');
    expect(sanitizeSettings({ triggerButton: 'right' }).triggerButton).toBe('right');
    expect(sanitizeSettings({ triggerButton: 'left' }).triggerButton).toBe('right');
  });
});

describe('exportSettingsJson & parseImportedSettings', () => {
  it('round-trips valid settings JSON', () => {
    const json = exportSettingsJson(DEFAULT_SETTINGS);
    const parsed = parseImportedSettings(json);

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.settings).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('returns an error for malformed JSON or non-object payloads', () => {
    expect(parseImportedSettings('{bad json')).toEqual({
      ok: false,
      error: 'Invalid JSON syntax.',
    });
    expect(parseImportedSettings('[1, 2, 3]')).toEqual({
      ok: false,
      error: 'Settings file must contain a JSON object.',
    });
  });
});
