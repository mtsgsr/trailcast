import {
  formatTriggerButtonLabel,
  type BypassModifier,
  type TrailcastSettings,
  type TriggerButton,
  type WheelSpeed,
} from '../../shared/defaults';
import { t, type MessageKey } from '../../shared/i18n';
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
  onChange: (updater: (prev: TrailcastSettings) => TrailcastSettings) => void;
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-5 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
              {t('triggerButtonLabel')}
            </span>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t('triggerButtonHint')}
            </p>
            <div
              className="grid grid-cols-2 gap-1.5 pt-1"
              role="group"
              aria-label={t('triggerButtonLabel')}
            >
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
                    {t(option.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div>
              <div className="flex justify-between text-sm">
                <label
                  htmlFor="segment-distance-range"
                  className="font-medium text-zinc-800 dark:text-zinc-200"
                >
                  {t('segmentDistanceLabel')}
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
                  {t('activationDeadzoneLabel')}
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
            <label className="flex items-start justify-between gap-3">
              <div>
                <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  {t('rockerGesturesLabel')}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t('rockerGesturesHint')}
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
                  {t('wheelGesturesLabel')}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t('wheelGesturesHint')}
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
              <div className="ml-4 space-y-3 border-l-2 border-zinc-200 pl-3 dark:border-zinc-700">
                <div className="space-y-1.5">
                  <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    {t('wheelSpeedLabel')}
                  </span>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t('wheelSpeedHint')}
                  </p>
                  <div
                    className="grid grid-cols-3 gap-1.5 pt-1"
                    role="group"
                    aria-label={t('wheelSpeedLabel')}
                  >
                    {WHEEL_SPEED_OPTIONS.map((option) => {
                      const selected = settings.wheelSpeed === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            onChange((prev) => ({ ...prev, wheelSpeed: option.value }))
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

                <label className="flex items-start justify-between gap-3">
                  <div>
                    <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                      {t('invertWheelLabel')}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {t('invertWheelHint')}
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
              </div>
            )}

            {settings.triggerButton === 'right' && (
              <label className="flex items-start justify-between gap-3">
                <div>
                  <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    {t('doubleRightClickLabel')}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t('doubleRightClickHint')}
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

            <label className="flex items-start justify-between gap-3">
              <div>
                <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  {t('protectPinnedTabsLabel')}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t('protectPinnedTabsHint')}
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.protectPinnedTabs}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    protectPinnedTabs: e.target.checked,
                  }))
                }
                className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
              />
            </label>

            <label className="flex items-start justify-between gap-3">
              <div>
                <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  {t('cancelOnIdleLabel')}
                </span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t('cancelOnIdleHint')}
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.cancelOnIdle}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    cancelOnIdle: e.target.checked,
                  }))
                }
                className="mt-1 h-4 w-4 shrink-0 accent-rose-600"
              />
            </label>

            <div className="space-y-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {t('bypassModifierLabel')}
              </span>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {t(
                  'bypassModifierHint',
                  formatTriggerButtonLabel(settings.triggerButton).toLowerCase(),
                )}
              </p>
              <div
                className="grid grid-cols-4 gap-1.5 pt-1"
                role="group"
                aria-label={t('bypassModifierLabel')}
              >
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
                      {t(option.labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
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
