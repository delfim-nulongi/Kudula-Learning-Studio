import React, { useId } from 'react';

interface FieldBaseProps {
  label: string;
  helperText?: string;
  error?: string;
}

export interface TextInputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    FieldBaseProps {}

export function TextInput({
  label,
  helperText,
  error,
  id,
  className = '',
  ...props
}: TextInputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const helperId = `${fieldId}-helper`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-xs font-medium text-[var(--color-text-primary)]">
        {label}
      </label>
      <input
        id={fieldId}
        aria-invalid={Boolean(error)}
        aria-describedby={helperText || error ? helperId : undefined}
        className={`h-9 w-full rounded-lg border bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] transition-colors focus:border-[var(--color-action-primary)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
          error ? 'border-[var(--color-status-error)]' : 'border-[var(--color-border-strong)]'
        } ${className}`}
        {...props}
      />
      {(error || helperText) && (
        <p
          id={helperId}
          className={`text-xs ${
            error ? 'text-[var(--color-status-error)]' : 'text-[var(--color-text-muted)]'
          }`}
        >
          {error ?? helperText}
        </p>
      )}
    </div>
  );
}

export interface SelectInputProps
  extends React.SelectHTMLAttributes<HTMLSelectElement>,
    FieldBaseProps {
  options: Array<{ value: string; label: string }>;
}

export function SelectInput({
  label,
  helperText,
  error,
  options,
  id,
  className = '',
  ...props
}: SelectInputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const helperId = `${fieldId}-helper`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={fieldId} className="block text-xs font-medium text-[var(--color-text-primary)]">
        {label}
      </label>
      <select
        id={fieldId}
        aria-invalid={Boolean(error)}
        aria-describedby={helperText || error ? helperId : undefined}
        className={`h-9 w-full rounded-lg border bg-[var(--color-bg-surface)] px-3 text-sm text-[var(--color-text-primary)] transition-colors focus:border-[var(--color-action-primary)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
          error ? 'border-[var(--color-status-error)]' : 'border-[var(--color-border-strong)]'
        } ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {(error || helperText) && (
        <p
          id={helperId}
          className={`text-xs ${
            error ? 'text-[var(--color-status-error)]' : 'text-[var(--color-text-muted)]'
          }`}
        >
          {error ?? helperText}
        </p>
      )}
    </div>
  );
}

export function SwitchControl({
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-[var(--color-text-primary)]">
          {label}
        </label>
        {description && (
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">{description}</p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
          checked
            ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]'
            : 'border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5.5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  );
}
