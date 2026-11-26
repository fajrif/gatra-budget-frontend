import React, {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { ChevronDown, Search, X } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  /** Shown greyed out and cannot be picked (e.g. a child of a group that is chosen as a whole). */
  disabled?: boolean;
  /** Indents the option under the previous one, to render a nested list. */
  indent?: boolean;
}

export interface SelectProps {
  /** Options rendered in the dropdown. */
  options?: SelectOption[];
  /** Currently selected value. */
  value?: string;
  /** Receives the selected option value, or `''` when cleared. */
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Renders the trigger in an error state. */
  error?: boolean;
  /** Enable search (default: true). */
  searchable?: boolean;
  /** Show clear button (default: true). */
  clearable?: boolean;
  /** Message when no options (default: "No options available"). */
  emptyMessage?: string;
  /** Extra attributes spread onto the wrapper element. */
  [key: string]: unknown;
}

/**
 * Select Component - A searchable select component that works with react-hook-form
 */
const Select = ({
  options = [],
  value,
  onChange,
  placeholder = 'Pilih...',
  disabled = false,
  className = '',
  error = false,
  searchable = true,
  clearable = true,
  emptyMessage = 'Tidak ada opsi tersedia',
  ...props
}: SelectProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const selectRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [dropdownPos, setDropdownPos] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
  } | null>(null);

  // The dropdown is portaled to <body> with fixed coordinates, so a scrolling ancestor
  // (e.g. a dialog form with overflow-y-auto) can never clip it.
  useLayoutEffect(() => {
    if (!isOpen) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      const openUp = spaceBelow < 260 && spaceAbove > spaceBelow;
      setDropdownPos({
        left: rect.left,
        width: rect.width,
        ...(openUp ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      });
    };

    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen]);

  // Get selected option label
  const selectedOption = options.find((opt) => opt.value === value);
  const selectedLabel = selectedOption?.label || '';

  // Filter options based on search term
  const filteredOptions =
    searchable && searchTerm
      ? options.filter((option) => option.label.toLowerCase().includes(searchTerm.toLowerCase()))
      : options;

  // Handle click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!selectRef.current?.contains(target) && !dropdownRef.current?.contains(target)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Auto-focus search input when dropdown opens
  useEffect(() => {
    if (isOpen && searchable && searchInputRef.current) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 0);
    }
  }, [isOpen, searchable]);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isOpen) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const handleToggle = () => {
    if (!disabled) {
      setIsOpen(!isOpen);
      if (isOpen) {
        setSearchTerm('');
      }
    }
  };

  const handleSelect = (option: SelectOption) => {
    if (option.disabled) return;
    onChange(option.value);
    setIsOpen(false);
    setSearchTerm('');
  };

  const handleClear = (e: ReactMouseEvent) => {
    e.stopPropagation();
    onChange('');
    setSearchTerm('');
  };

  return (
    <div ref={selectRef} className={cn('relative w-full', className)} {...props}>
      {/* Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        disabled={disabled}
        className={cn(
          'flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm',
          'ring-offset-background placeholder:text-muted-foreground',
          'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
          'disabled:cursor-not-allowed disabled:opacity-50',
          'transition-colors',
          error && 'border-red-500 focus:ring-red-500',
        )}
      >
        <span className={cn('truncate', !selectedLabel && 'text-muted-foreground')}>
          {selectedLabel || placeholder}
        </span>

        <div className="flex items-center gap-1">
          {clearable && selectedLabel && !disabled && (
            <X
              className="h-4 w-4 opacity-50 hover:opacity-100 transition-opacity"
              onClick={handleClear}
            />
          )}
          <ChevronDown
            className={cn(
              'h-4 w-4 opacity-50 transition-transform',
              isOpen && 'transform rotate-180',
            )}
          />
        </div>
      </button>

      {/* Dropdown */}
      {isOpen && dropdownPos && createPortal(
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            zIndex: 100,
            left: dropdownPos.left,
            width: dropdownPos.width,
            top: dropdownPos.top,
            bottom: dropdownPos.bottom,
          }}
          className="rounded-md border bg-popover text-popover-foreground shadow-md animate-in fade-in-0 zoom-in-95">
          {/* Search Input */}
          {searchable && (
            <div className="flex items-center border-b px-3 py-2 bg-background/50">
              <Search className="h-4 w-4 opacity-50 mr-2 flex-shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                placeholder="Cari..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <X
                  className="h-4 w-4 opacity-50 hover:opacity-100 cursor-pointer transition-opacity ml-2 flex-shrink-0"
                  onClick={() => setSearchTerm('')}
                />
              )}
            </div>
          )}

          {/* Options List */}
          <div className="max-h-60 overflow-auto p-1">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option) => (
                <div
                  key={option.value}
                  onClick={() => handleSelect(option)}
                  aria-disabled={option.disabled || undefined}
                  className={cn(
                    'relative flex w-full select-none items-center rounded-sm py-2 px-3 text-sm outline-none',
                    'transition-colors',
                    option.indent && 'pl-8',
                    option.disabled
                      ? 'cursor-not-allowed text-slate-400'
                      : 'cursor-pointer hover:bg-accent hover:text-accent-foreground',
                    option.value === value && 'bg-accent/50 font-medium',
                  )}
                >
                  {option.label}
                  {option.value === value && <span className="ml-auto text-xs opacity-50">✓</span>}
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-sm text-muted-foreground">
                {searchTerm ? 'Hasil tidak ditemukan.' : emptyMessage}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
};

Select.displayName = 'Select';

export default Select;