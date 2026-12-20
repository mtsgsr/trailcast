import type { UpdateSettingsOptions } from '../../hooks/use-settings';
import {
  TRAIL_COLOR_SWATCHES,
  type HudPosition,
  type TrailcastSettings,
} from '../../shared/defaults';
import { t, type MessageKey } from '../../shared/i18n';
import { OptionButtonGroup, RangeSliderRow, ToggleRow } from '../FormControls/FormControls';
import { GesturePad } from '../GesturePad/GesturePad';

const HUD_POSITION_OPTIONS: ReadonlyArray<{ value: HudPosition; labelKey: MessageKey }> = [
  { value: 'center', labelKey: 'hudPosCenter' },
  { value: 'top', labelKey: 'hudPosTop' },
  { value: 'bottom', labelKey: 'hudPosBottom' },
  { value: 'cursor', labelKey: 'hudPosCursor' },
];

interface AppearanceFormProps {
  settings: TrailcastSettings;
  onChange: (
    updater: (prev: TrailcastSettings) => TrailcastSettings,
    options?: UpdateSettingsOptions,
  ) => void;
}

export function AppearanceForm({ settings, onChange }: AppearanceFormProps) {
  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          {t('appearanceHeading')}
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {t('appearanceSubtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        <div className="space-y-5 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="space-y-3">
            <ToggleRow
              align="center"
              label={t('showTrailLabel')}
              checked={settings.trail.enabled}
              onChange={(enabled) =>
                onChange((prev) => ({ ...prev, trail: { ...prev.trail, enabled } }))
              }
            />

            <ToggleRow
              align="center"
              label={t('showHudLabel')}
              checked={settings.trail.showHud}
              onChange={(showHud) =>
                onChange((prev) => ({ ...prev, trail: { ...prev.trail, showHud } }))
              }
            />

            {settings.trail.showHud && (
              <div className="pt-1">
                <OptionButtonGroup
                  label={t('hudPositionLabel')}
                  labelSize="xs"
                  options={HUD_POSITION_OPTIONS}
                  value={settings.trail.hudPosition}
                  onChange={(hudPosition) =>
                    onChange((prev) => ({ ...prev, trail: { ...prev.trail, hudPosition } }))
                  }
                  columnsClass="grid-cols-2 sm:grid-cols-4"
                />
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {t('trailColorLabel')}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {TRAIL_COLOR_SWATCHES.map((swatch) => {
                const selected =
                  settings.trail.color.toLowerCase() === swatch.value.toLowerCase();
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    aria-label={t('trailColorSwatchAria', t(swatch.labelKey))}
                    aria-pressed={selected}
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        trail: { ...prev.trail, color: swatch.value },
                      }))
                    }
                    className={`h-7 w-7 rounded-full border-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 ${
                      selected
                        ? 'scale-110 border-zinc-900 dark:border-white'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: swatch.value }}
                  />
                );
              })}

              <label className="ml-1 inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                <span>{t('trailColorCustom')}</span>
                <input
                  type="color"
                  aria-label={t('trailColorCustomAria')}
                  value={settings.trail.color}
                  onChange={(e) =>
                    onChange(
                      (prev) => ({
                        ...prev,
                        trail: { ...prev.trail, color: e.target.value },
                      }),
                      { debounceMs: 180 },
                    )
                  }
                  className="h-7 w-8 cursor-pointer rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                />
              </label>
            </div>
          </div>

          <div className="space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <RangeSliderRow
              id="trail-width-range"
              label={t('trailWidthLabel')}
              valueLabel={`${settings.trail.lineWidth}px`}
              min={2}
              max={10}
              value={settings.trail.lineWidth}
              onChange={(lineWidth) =>
                onChange(
                  (prev) => ({ ...prev, trail: { ...prev.trail, lineWidth } }),
                  { debounceMs: 180 },
                )
              }
            />

            <RangeSliderRow
              id="trail-opacity-range"
              label={t('trailOpacityLabel')}
              valueLabel={`${Math.round(settings.trail.opacity * 100)}%`}
              min={20}
              max={100}
              step={5}
              value={Math.round(settings.trail.opacity * 100)}
              onChange={(percent) =>
                onChange(
                  (prev) => ({ ...prev, trail: { ...prev.trail, opacity: percent / 100 } }),
                  { debounceMs: 180 },
                )
              }
            />
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 lg:sticky lg:top-6 dark:border-zinc-800 dark:bg-zinc-900">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {t('liveTestPadHeading')}
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('liveTestPadDescription')}
          </p>
          <GesturePad mode="sandbox" settings={settings} />
        </div>
      </div>
    </section>
  );
}
