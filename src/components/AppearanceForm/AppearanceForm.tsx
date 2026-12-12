import {
  TRAIL_COLOR_SWATCHES,
  formatTriggerButtonLabel,
  type BypassModifier,
  type HudPosition,
  type TrailcastSettings,
  type TriggerButton,
} from '../../shared/defaults';
import { GesturePad } from '../GesturePad/GesturePad';

const HUD_POSITION_OPTIONS: ReadonlyArray<{ value: HudPosition; label: string }> = [
  { value: 'center', label: 'Center' },
  { value: 'top', label: 'Top' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'cursor', label: 'Near Cursor' },
];

const BYPASS_MODIFIER_OPTIONS: ReadonlyArray<{ value: BypassModifier; label: string }> = [
  { value: 'shift', label: 'Shift' },
  { value: 'alt', label: 'Alt' },
  { value: 'ctrl', label: 'Ctrl' },
  { value: 'none', label: 'Off' },
];

const TRIGGER_BUTTON_OPTIONS: ReadonlyArray<{ value: TriggerButton; label: string }> = [
  { value: 'right', label: 'Right-click' },
  { value: 'middle', label: 'Middle-click' },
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
          Appearance & Feel
        </h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Customize how the gesture trail looks and tune stroke sensitivity. Changes preview
          live in the test pad.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-5 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Show gesture trail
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
                Show HUD action label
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
                  HUD position
                </span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label="HUD position">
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
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Trail Color
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {TRAIL_COLOR_SWATCHES.map((swatch) => {
                const selected =
                  settings.trail.color.toLowerCase() === swatch.value.toLowerCase();
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    aria-label={`Use ${swatch.name} trail color`}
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
                <span>Custom</span>
                <input
                  type="color"
                  aria-label="Custom trail color"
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
                  Trail width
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
                  Trail opacity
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

            <div>
              <div className="flex justify-between text-sm">
                <label
                  htmlFor="segment-distance-range"
                  className="font-medium text-zinc-800 dark:text-zinc-200"
                >
                  Stroke segment distance
                </label>
                <span className="font-mono text-xs text-zinc-500">
                  {settings.sensitivity.minSegmentDistance}px
                </span>
              </div>
              <input
                id="segment-distance-range"
                type="range"
                min={14}
                max={60}
                value={settings.sensitivity.minSegmentDistance}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    sensitivity: {
                      ...prev.sensitivity,
                      minSegmentDistance: Number(e.target.value),
                    },
                  }))
                }
                className="mt-1.5 w-full accent-rose-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm">
                <label
                  htmlFor="activation-distance-range"
                  className="font-medium text-zinc-800 dark:text-zinc-200"
                >
                  Activation deadzone
                </label>
                <span className="font-mono text-xs text-zinc-500">
                  {settings.sensitivity.activationDistance}px
                </span>
              </div>
              <input
                id="activation-distance-range"
                type="range"
                min={4}
                max={32}
                value={settings.sensitivity.activationDistance}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    sensitivity: {
                      ...prev.sensitivity,
                      activationDistance: Number(e.target.value),
                    },
                  }))
                }
                className="mt-1.5 w-full accent-rose-600"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Trigger button
              </span>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Choose which mouse button starts stroke gestures.
              </p>
              <div className="grid grid-cols-2 gap-1.5 pt-1" role="group" aria-label="Trigger button">
                {TRIGGER_BUTTON_OPTIONS.map((option) => {
                  const selected = settings.triggerButton === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        onChange((prev) => ({ ...prev, triggerButton: option.value }))
                      }
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-rose-600 ${
                        selected
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-start justify-between gap-3 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <div>
                <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Rocker gestures
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Hold right-click + left-click for Back; hold left-click + right-click for
                  Forward.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.rockerGestures}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, rockerGestures: e.target.checked }))
                }
                className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
              />
            </label>

            <label className="flex items-start justify-between gap-3">
              <div>
                <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Wheel gestures
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  Hold right-click and scroll up or down to switch between tabs.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.wheelGestures}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, wheelGestures: e.target.checked }))
                }
                className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
              />
            </label>

            {settings.wheelGestures && (
              <label className="ml-4 flex items-start justify-between gap-3 border-l-2 border-zinc-200 pl-3 dark:border-zinc-700">
                <div>
                  <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Invert wheel direction
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    Scroll up for next tab and scroll down for previous tab.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.invertWheelDirection}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      invertWheelDirection: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
                />
              </label>
            )}

            {settings.triggerButton === 'right' && (
              <label className="flex items-start justify-between gap-3">
                <div>
                  <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Double right-click for context menu (macOS / Linux)
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    Suppresses the first context menu on mouse down and opens it on a quick
                    second right-click.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={settings.doubleRightClickContextMenu}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      doubleRightClickContextMenu: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
                />
              </label>
            )}

            <div className="space-y-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Bypass modifier
              </span>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Hold this key while using {formatTriggerButtonLabel(settings.triggerButton).toLowerCase()} to temporarily bypass gestures on any site.
              </p>
              <div className="grid grid-cols-4 gap-1.5 pt-1" role="group" aria-label="Bypass modifier">
                {BYPASS_MODIFIER_OPTIONS.map((option) => {
                  const selected = settings.bypassModifier === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        onChange((prev) => ({ ...prev, bypassModifier: option.value }))
                      }
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-rose-600 ${
                        selected
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Live Test Pad
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Draw any of your configured gestures below (for example, ↓ → for Close Tab or → ↑
            for New Tab) to test trail color and sensitivity.
          </p>
          <GesturePad mode="sandbox" settings={settings} />
        </div>
      </div>
    </section>
  );
}
