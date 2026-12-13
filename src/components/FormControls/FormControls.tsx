import { t, type MessageKey } from '../../shared/i18n';

interface ToggleRowProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  align?: 'center' | 'start';
}

export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  align = 'start',
}: ToggleRowProps) {
  const isCentered = align === 'center';
  return (
    <label
      className={`flex justify-between gap-3 ${isCentered ? 'items-center' : 'items-start'}`}
    >
      {hint ? (
        <div>
          <span className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            {label}
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">{hint}</span>
        </div>
      ) : (
        <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200">{label}</span>
      )}
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className={`${isCentered ? '' : 'mt-1 '}h-4 w-4 shrink-0 accent-rose-600`}
      />
    </label>
  );
}

interface OptionButtonGroupProps<T extends string> {
  label: string;
  hint?: string;
  labelSize?: 'sm' | 'xs';
  options: ReadonlyArray<{ value: T; labelKey: MessageKey }>;
  value: T;
  onChange: (value: T) => void;
  columnsClass: string;
}

export function OptionButtonGroup<T extends string>({
  label,
  hint,
  labelSize = 'sm',
  options,
  value,
  onChange,
  columnsClass,
}: OptionButtonGroupProps<T>) {
  return (
    <div className="space-y-1.5">
      <span
        className={
          labelSize === 'xs'
            ? 'block text-xs font-medium text-zinc-600 dark:text-zinc-400'
            : 'block text-sm font-medium text-zinc-800 dark:text-zinc-200'
        }
      >
        {label}
      </span>
      {hint && <p className="text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>}
      <div className={`grid gap-1.5 pt-1 ${columnsClass}`} role="group" aria-label={label}>
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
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
  );
}

interface RangeSliderRowProps {
  id: string;
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
}

export function RangeSliderRow({
  id,
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: RangeSliderRowProps) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <label htmlFor={id} className="font-medium text-zinc-800 dark:text-zinc-200">
          {label}
        </label>
        <span className="font-mono text-xs text-zinc-500">{valueLabel}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 w-full accent-rose-600"
      />
    </div>
  );
}
