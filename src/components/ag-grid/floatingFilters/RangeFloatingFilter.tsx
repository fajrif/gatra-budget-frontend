import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { CustomFloatingFilterProps } from 'ag-grid-react';
import type { DateFilterModel, NumberFilterModel } from 'ag-grid-community';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDate } from '@/utils/formatters';

// The grid's date filter has no "on or after" / "on or before", so an open end of a
// range is sent as inRange up to these bounds.
const MIN_DATE = '1900-01-01';
const MAX_DATE = '2999-12-31';

const PANEL_WIDTH = 232;

/**
 * Sets the column's filter through the grid API. The component's own `onModelChange` calls the
 * filter's deprecated `setModel()` (AG Grid warning #286).
 */
const useApplyModel = ({ api, column }: CustomFloatingFilterProps) =>
  (model: DateFilterModel | NumberFilterModel | null) => {
    void api.setColumnFilterModel(column, model).then(() => api.onFilterChanged());
  };

interface RangeFieldProps {
  label: string;
  /** Short text of the applied range, or null when the column is not filtered. */
  summary: string | null;
  onClear: () => void;
  /** The panel body; call `close` after applying. */
  children: (close: () => void) => ReactNode;
}

/** The button in the floating filter row, and the panel it opens under itself. */
const RangeField = ({ label, summary, onClear, children }: RangeFieldProps) => {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const open = position !== null;

  const close = () => setPosition(null);

  const toggle = () => {
    if (open) return close();
    const rect = buttonRef.current!.getBoundingClientRect();
    // Fixed positioning outside the grid: the header clips anything drawn inside it.
    setPosition({ top: rect.bottom + 4, left: Math.max(8, Math.min(rect.left, window.innerWidth - PANEL_WIDTH - 8)) });
  };

  useLayoutEffect(() => {
    if (open) panelRef.current?.querySelector('input')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      const target = e.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setPosition(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPosition(null);
    };
    const dismiss = () => setPosition(null);
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', dismiss);
    window.addEventListener('scroll', outside, true);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('scroll', outside, true);
    };
  }, [open]);

  return (
    <div className="group relative flex w-full min-w-0 items-center">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={`Filter ${label}`}
        aria-expanded={open}
        title={summary ?? `Filter ${label}`}
        className={`h-6 w-full min-w-0 truncate rounded border bg-background px-1 text-left text-[11px] font-normal tracking-tight ${
          summary ? 'border-primary text-foreground' : 'border-input text-muted-foreground'
        }`}
      >
        {summary ?? 'Semua'}
      </button>
      {summary && (
        <button
          type="button"
          onClick={() => {
            onClear();
            close();
          }}
          aria-label={`Hapus filter ${label}`}
          // Over the end of the button, only on hover or focus, so the range keeps the full width.
          className="absolute right-0.5 rounded bg-background p-0.5 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
        >
          <X className="h-3 w-3" />
        </button>
      )}
      {position &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label={`Filter ${label}`}
            style={{ position: 'fixed', top: position.top, left: position.left, width: PANEL_WIDTH }}
            className="z-50 rounded-md border bg-background p-3 text-xs shadow-lg"
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </div>
  );
};

interface RangeFormProps {
  initial: [string, string];
  labels: [string, string];
  /** Turns the typed text into what the input keeps and shows. */
  clean?: (value: string) => string;
  inputProps: { type: 'date' } | { type: 'text'; inputMode: 'numeric'; placeholder: string };
  onApply: (from: string, to: string) => void;
  onReset: () => void;
}

const RangeForm = ({ initial, labels, clean = (v) => v, inputProps, onApply, onReset }: RangeFormProps) => {
  const [from, setFrom] = useState(initial[0]);
  const [to, setTo] = useState(initial[1]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onApply(from, to);
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      {[
        { label: labels[0], value: from, set: setFrom },
        { label: labels[1], value: to, set: setTo },
      ].map((field) => (
        <label key={field.label} className="flex items-center gap-2">
          <span className="w-12 shrink-0 text-muted-foreground">{field.label}</span>
          <Input
            {...inputProps}
            className="h-8 px-2 text-xs"
            value={field.value}
            onChange={(e) => field.set(clean(e.target.value))}
          />
        </label>
      ))}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" size="xs" onClick={onReset}>
          Reset
        </Button>
        <Button type="submit" size="xs">
          Terapkan
        </Button>
      </div>
    </form>
  );
};

export const DateRangeFloatingFilter = (props: CustomFloatingFilterProps) => {
  const { model, column } = props;
  const setModel = useApplyModel(props);
  const current = model as DateFilterModel | null;
  const read = (value: string | null | undefined) => {
    const day = value?.slice(0, 10) ?? '';
    return day === MIN_DATE || day === MAX_DATE ? '' : day;
  };
  const from = read(current?.dateFrom);
  const to = read(current?.dateTo);
  // Kept short for narrow columns: a range within one year names the year once ("1/9–10/9/26").
  const short = (day: string, withYear = true) => formatDate(day, withYear ? 'd/M/yy' : 'd/M');
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  const summary =
    from && to ? `${short(from, !sameYear)}–${short(to)}` : from ? `≥ ${short(from)}` : to ? `≤ ${short(to)}` : null;
  const label = column.getColDef().headerName ?? '';

  const apply = (a: string, b: string) => {
    if (!a && !b) return setModel(null);
    const [start, end] = a && b && a > b ? [b, a] : [a, b];
    setModel({
      filterType: 'date',
      type: 'inRange',
      dateFrom: `${start || MIN_DATE} 00:00:00`,
      dateTo: `${end || MAX_DATE} 00:00:00`,
    } satisfies DateFilterModel);
  };

  return (
    <RangeField label={label} summary={summary} onClear={() => setModel(null)}>
      {(close) => (
        <RangeForm
          initial={[from, to]}
          labels={['Dari', 'Sampai']}
          inputProps={{ type: 'date' }}
          onApply={(a, b) => {
            apply(a, b);
            close();
          }}
          onReset={() => {
            setModel(null);
            close();
          }}
        />
      )}
    </RangeField>
  );
};

const digits = new Intl.NumberFormat('id-ID');
const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

/** Keeps digits and a leading minus (Selisih can be negative), grouped by thousands. */
const cleanAmount = (value: string) => {
  const sign = value.trim().startsWith('-') ? '-' : '';
  const raw = value.replace(/\D/g, '');
  return raw ? sign + digits.format(Number(raw)) : sign;
};

const parseAmount = (value: string): number | null => {
  const raw = value.replace(/\./g, '');
  return raw === '' || raw === '-' ? null : Number(raw);
};

export const AmountRangeFloatingFilter = (props: CustomFloatingFilterProps) => {
  const { model, column } = props;
  const setModel = useApplyModel(props);
  const current = model as NumberFilterModel | null;
  const min = current && current.type !== 'lessThanOrEqual' ? (current.filter ?? null) : null;
  const max =
    current?.type === 'inRange' ? (current.filterTo ?? null) : current?.type === 'lessThanOrEqual' ? (current.filter ?? null) : null;
  // "150 jt–190 jt" is written "150–190 jt" when both ends share the unit.
  const between = (a: number, b: number) => {
    const [low, unit] = compact.format(a).split(/\s/);
    const high = compact.format(b);
    return `${unit && unit === high.split(/\s/)[1] ? low : compact.format(a)}–${high}`;
  };
  const summary =
    min !== null && max !== null
      ? between(min, max)
      : min !== null
        ? `≥ ${compact.format(min)}`
        : max !== null
          ? `≤ ${compact.format(max)}`
          : null;
  const label = column.getColDef().headerName ?? '';

  const apply = (a: string, b: string) => {
    const x = parseAmount(a);
    const y = parseAmount(b);
    if (x !== null && y !== null) {
      setModel({ filterType: 'number', type: 'inRange', filter: Math.min(x, y), filterTo: Math.max(x, y) });
    } else if (x !== null) {
      setModel({ filterType: 'number', type: 'greaterThanOrEqual', filter: x });
    } else if (y !== null) {
      setModel({ filterType: 'number', type: 'lessThanOrEqual', filter: y });
    } else {
      setModel(null);
    }
  };

  const show = (n: number | null) => (n === null ? '' : digits.format(n));

  return (
    <RangeField label={label} summary={summary} onClear={() => setModel(null)}>
      {(close) => (
        <RangeForm
          initial={[show(min), show(max)]}
          labels={['Min', 'Max']}
          clean={cleanAmount}
          inputProps={{ type: 'text', inputMode: 'numeric', placeholder: 'Rp' }}
          onApply={(a, b) => {
            apply(a, b);
            close();
          }}
          onReset={() => {
            setModel(null);
            close();
          }}
        />
      )}
    </RangeField>
  );
};
