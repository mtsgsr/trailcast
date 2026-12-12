export type OptionsSectionId = 'gestures' | 'appearance' | 'behavior' | 'excluded' | 'backup';

export const VALID_OPTIONS_SECTIONS = new Set<OptionsSectionId>([
  'gestures',
  'appearance',
  'behavior',
  'excluded',
  'backup',
]);

export function parseOptionsSectionHash(hash: string): OptionsSectionId {
  const normalized = hash.replace(/^#/, '').trim();
  if (VALID_OPTIONS_SECTIONS.has(normalized as OptionsSectionId)) {
    return normalized as OptionsSectionId;
  }
  return 'gestures';
}
