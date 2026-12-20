import type { UpdateSettingsOptions } from '../../hooks/use-settings';
import {
  formatTriggerButtonLabel,
  type BypassModifier,
  type TrailcastSettings,
  type TriggerButton,
  type WheelSpeed,
} from '../../shared/defaults';
import { t, type MessageKey } from '../../shared/i18n';
import { OptionButtonGroup, RangeSliderRow, ToggleRow } from '../FormControls/FormControls';
import { GesturePad } from '../GesturePad/GesturePad';

const BYPASS_MODIFIER_OPTIONS: ReadonlyArray<{ value: BypassModifier; labelKey: MessageKey }> = [
  { value: 'shift', labelKey: 'bypassShift' },
  { value: 'alt', labelKey: 'bypassAlt' },
  { value: 'ctrl', labelKey: 'bypassCtrl' },
  { value: 'none', labelKey: 'bypassOff' },
];

const TRIGGER_BUTTON_OPTIONS: ReadonlyArray<{ value: TriggerButton; labelKey: MessageKey }> = [
  { value: 'right', labelKey: 'triggerRight' },
  { value: 'middle', labelKey: 'triggerMiddle' },
];

const WHEEL_SPEED_OPTIONS: ReadonlyArray<{ value: WheelSpeed; labelKey: MessageKey }> = [
  { value: 'fast', labelKey: 'wheelSpeedFast' },
  { value: 'normal', labelKey: 'wheelSpeedNormal' },
  { value: 'slow', labelKey: 'wheelSpeedSlow' },
];

interface BehaviorFormProps {
  settings: TrailcastSettings;
  onChange: (
    updater: (prev: TrailcastSettings) => TrailcastSettings,
    options?: UpdateSettingsOptions,
  ) => void;
}

export function BehaviorForm({ settings, onChange }: BehaviorFormProps) {
  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          {t('behaviorHeading')}
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {t('behaviorSubtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <div className="space-y-5 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <OptionButtonGroup
            label={t('triggerButtonLabel')}
            hint={t('triggerButtonHint')}
            options={TRIGGER_BUTTON_OPTIONS}
            value={settings.triggerButton}
            onChange={(triggerButton) => onChange((prev) => ({ ...prev, triggerButton }))}
            columnsClass="grid-cols-2"
          />

          <div className="space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <RangeSliderRow
              id="segment-distance-range"
              label={t('segmentDistanceLabel')}
              valueLabel={`${settings.sensitivity.minSegmentDistance}px`}
              min={14}
              max={60}
              value={settings.sensitivity.minSegmentDistance}
              onChange={(minSegmentDistance) =>
                onChange(
                  (prev) => ({
                    ...prev,
                    sensitivity: { ...prev.sensitivity, minSegmentDistance },
                  }),
                  { debounceMs: 180 },
                )
              }
            />

            <RangeSliderRow
              id="activation-distance-range"
              label={t('activationDeadzoneLabel')}
              valueLabel={`${settings.sensitivity.activationDistance}px`}
              min={4}
              max={32}
              value={settings.sensitivity.activationDistance}
              onChange={(activationDistance) =>
                onChange(
                  (prev) => ({
                    ...prev,
                    sensitivity: { ...prev.sensitivity, activationDistance },
                  }),
                  { debounceMs: 180 },
                )
              }
            />
          </div>

          <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <ToggleRow
              label={t('rockerGesturesLabel')}
              hint={t('rockerGesturesHint')}
              checked={settings.rockerGestures}
              onChange={(rockerGestures) => onChange((prev) => ({ ...prev, rockerGestures }))}
            />

            <ToggleRow
              label={t('wheelGesturesLabel')}
              hint={t('wheelGesturesHint')}
              checked={settings.wheelGestures}
              onChange={(wheelGestures) => onChange((prev) => ({ ...prev, wheelGestures }))}
            />

            {settings.wheelGestures && (
              <div className="ml-4 space-y-3 border-l-2 border-zinc-200 pl-3 dark:border-zinc-700">
                <OptionButtonGroup
                  label={t('wheelSpeedLabel')}
                  hint={t('wheelSpeedHint')}
                  options={WHEEL_SPEED_OPTIONS}
                  value={settings.wheelSpeed}
                  onChange={(wheelSpeed) => onChange((prev) => ({ ...prev, wheelSpeed }))}
                  columnsClass="grid-cols-3"
                />

                <ToggleRow
                  label={t('invertWheelLabel')}
                  hint={t('invertWheelHint')}
                  checked={settings.invertWheelDirection}
                  onChange={(invertWheelDirection) =>
                    onChange((prev) => ({ ...prev, invertWheelDirection }))
                  }
                />
              </div>
            )}

            {settings.triggerButton === 'right' && (
              <ToggleRow
                label={t('doubleRightClickLabel')}
                hint={t('doubleRightClickHint')}
                checked={settings.doubleRightClickContextMenu}
                onChange={(doubleRightClickContextMenu) =>
                  onChange((prev) => ({ ...prev, doubleRightClickContextMenu }))
                }
              />
            )}

            <ToggleRow
              label={t('protectPinnedTabsLabel')}
              hint={t('protectPinnedTabsHint')}
              checked={settings.protectPinnedTabs}
              onChange={(protectPinnedTabs) =>
                onChange((prev) => ({ ...prev, protectPinnedTabs }))
              }
            />

            <ToggleRow
              label={t('cancelOnIdleLabel')}
              hint={t('cancelOnIdleHint')}
              checked={settings.cancelOnIdle}
              onChange={(cancelOnIdle) => onChange((prev) => ({ ...prev, cancelOnIdle }))}
            />

            <div className="border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <OptionButtonGroup
                label={t('bypassModifierLabel')}
                hint={t(
                  'bypassModifierHint',
                  formatTriggerButtonLabel(settings.triggerButton).toLowerCase(),
                )}
                options={BYPASS_MODIFIER_OPTIONS}
                value={settings.bypassModifier}
                onChange={(bypassModifier) => onChange((prev) => ({ ...prev, bypassModifier }))}
                columnsClass="grid-cols-4"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 lg:sticky lg:top-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t('liveTestPadHeading')}
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('behaviorTestPadDescription')}
          </p>
          <GesturePad mode="sandbox" settings={settings} />
        </div>
      </div>
    </section>
  );
}
