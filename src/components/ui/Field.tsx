import { useId, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";

const CONTROL =
  "k-ui w-full rounded-[10px] border bg-raised px-3.5 font-text text-[15px] text-ink placeholder:text-ink-3 " +
  "transition-[border-color,box-shadow] duration-200 hover:border-ink-3 " +
  "focus:border-ink focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--k-ink)_12%,transparent)] focus:outline-none " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const INVALID =
  "border-danger shadow-[0_0_0_3px_color-mix(in_srgb,var(--k-danger)_14%,transparent)] hover:border-danger";

interface FieldFrameProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  children: (ids: { inputId: string; describedBy?: string; invalid: boolean }) => ReactNode;
}

/** Libellé, aide et message d'erreur reliés au champ (accessibles). */
function FieldFrame({ label, hint, error, required, children }: FieldFrameProps) {
  const inputId = useId();
  const hintId = `${inputId}-aide`;
  const errorId = `${inputId}-erreur`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className="grid gap-2">
      <label htmlFor={inputId} className="font-ui text-sm font-semibold text-ink">
        {label}
        {required && (
          <span className="text-action-ink" aria-hidden="true">
            {" "}*
          </span>
        )}
      </label>
      {children({ inputId, describedBy, invalid: !!error })}
      {error && (
        <p id={errorId} className="flex items-center gap-1.5 font-ui text-[13px] font-medium text-danger" role="alert">
          <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.75" />
            <path d="M12 7.5v5.5M12 16.5v.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="font-ui text-[13px] text-ink-3">
          {hint}
        </p>
      )}
    </div>
  );
}

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  ref?: Ref<HTMLInputElement>;
}

export function TextField({ label, hint, error, required, className = "", ...rest }: TextFieldProps) {
  return (
    <FieldFrame label={label} hint={hint} error={error} required={required}>
      {({ inputId, describedBy, invalid }) => (
        <input
          id={inputId}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={`${CONTROL} min-h-12 ${invalid ? INVALID : "border-rule"} ${className}`}
          {...rest}
        />
      )}
    </FieldFrame>
  );
}

export interface TextAreaFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  ref?: Ref<HTMLTextAreaElement>;
}

export function TextAreaField({ label, hint, error, required, className = "", rows = 4, ...rest }: TextAreaFieldProps) {
  return (
    <FieldFrame label={label} hint={hint} error={error} required={required}>
      {({ inputId, describedBy, invalid }) => (
        <textarea
          id={inputId}
          rows={rows}
          required={required}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={`${CONTROL} py-3 leading-relaxed ${invalid ? INVALID : "border-rule"} ${className}`}
          {...rest}
        />
      )}
    </FieldFrame>
  );
}

