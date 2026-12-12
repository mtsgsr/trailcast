import {
  TRAIL_COLOR_SWATCHES,
  type HudPosition,
  type TrailcastSettings,
} from '../../shared/defaults';
import { t, type MessageKey } from '../../shared/i18n';
import { GesturePad } from '../GesturePad/GesturePad';

const HUD_POSITION_OPTIONS: ReadonlyArray<{ value: HudPosition; labelKey: MessageKey }> = [
  { value: 'center', labelKey: 'hudPosCenter' },
  { value: 'top', labelKey: 'hudPosTop' },
  { value: 'bottom', labelKey: 'hudPosBottom' },
  { value: 'cursor', labelKey: 'hudPosCursor' },
];

interface AppearanceFormProps {
  settings: TrailcastSettings;
  onChange: (updater: (prev: TrailcastSettings) => TrailcastSettings) => void;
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-5 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {t('showTrailLabel')}
              </span>
              <input
                type="checkbox"
                checked={settings.trail.enabled}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    trail: { ...prev.trail, enabled: e.target.checked },
                  }))
                }
                className="h-4 w-4 accent-rose-600"
              />
            </label>

            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {t('showHudLabel')}
              </span>
              <input
                type="checkbox"
                checked={settings.trail.showHud}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    trail: { ...prev.trail, showHud: e.target.checked },
                  }))
                }
                className="h-4 w-4 accent-rose-600"
              />
            </label>

            {settings.trail.showHud && (
              <div className="space-y-1.5 pt-1">
                <span className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t('hudPositionLabel')}
                </span>
                <div
                  className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                  role="group"
                  aria-label={t('hudPositionLabel')}
                >
                  {HUD_POSITION_OPTIONS.map((option) => {
                    const selected = settings.trail.hudPosition === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          onChange((prev) => ({
                            ...prev,
                            trail: { ...prev.trail, hudPosition: option.value },
                          }))
                        }
                        className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-rose-600 ${
                          selected
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {t(option.labelKey)}
                      </button>
                    );
                  })}
                </div>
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
                    onChange((prev) => ({
                      ...prev,
                      trail: { ...prev.trail, color: e.target.value },
                    }))
                  }
                  className="h-7 w-8 cursor-pointer rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                />
              </label>
            </div>
          </div>

          <div className="space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div>
              <div className="flex justify-between text-sm">
                <label
                  htmlFor="trail-width-range"
                  className="font-medium text-zinc-800 dark:text-zinc-200"
                >
                  {t('trailWidthLabel')}
                </label>
                <span className="font-mono text-xs text-zinc-500">
                  {settings.trail.lineWidth}px
                </span>
              </div>
              <input
                id="trail-width-range"
                type="range"
                min={2}
                max={10}
                value={settings.trail.lineWidth}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    trail: { ...prev.trail, lineWidth: Number(e.target.value) },
                  }))
                }
                className="mt-1.5 w-full accent-rose-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <label
                  htmlFor="trail-opacity-range"
                  className="font-medium text-zinc-800 dark:text-zinc-200"
                >
                  {t('trailOpacityLabel')}
                </label>
                <span className="font-mono text-xs text-zinc-500">
                  {Math.round(settings.trail.opacity * 100)}%
                </span>
              </div>
              <input
                id="trail-opacity-range"
                type="range"
                min={20}
                max={100}
                step={5}
                value={Math.round(settings.trail.opacity * 100)}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    trail: { ...prev.trail, opacity: Number(e.target.value) / 100 },
                  }))
                }
                className="mt-1.5 w-full accent-rose-600"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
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
