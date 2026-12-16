"use client";

import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

import { FORM_CONTROL_CLASS } from "@/components/ui/form-control";
import {
  optionsFromSelectChildren,
  SearchableSelect,
} from "@/components/ui/searchable-select";

const LABEL_CLASS =
  "flex flex-col gap-1.5 text-sm text-[var(--text-muted)]";

function FieldLabel({
  label,
  required,
  className = "",
  children,
}: {
  label: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={`${LABEL_CLASS} ${className}`.trim()}>
      <span className="font-medium text-[var(--text)]">
        {label}
        {required ? " *" : ""}
      </span>
      {children}
    </label>
  );
}

type FormSelectProps = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "className" | "onChange"
> & {
  label: string;
  onChange: (value: string) => void;
  className?: string;
  controlClassName?: string;
};

export function FormSelect({
  label,
  onChange,
  className = "",
  controlClassName = "",
  required,
  children,
  value,
  disabled,
  ...props
}: FormSelectProps) {
  const options = optionsFromSelectChildren(children);
  const selected = value == null ? "" : String(value);
  const placeholder =
    options.find((o) => o.value === "")?.label ||
    options[0]?.label ||
    "Select…";

  return (
    <FieldLabel label={label} required={required} className={className}>
      <SearchableSelect
        options={options}
        value={selected}
        onChange={onChange}
        disabled={Boolean(disabled)}
        placeholder={placeholder}
        minWidthClass="w-full min-w-0"
        triggerClassName={`${FORM_CONTROL_CLASS} ${controlClassName}`.trim()}
      />
      {/* Keep name/required for native form semantics when present. */}
      {props.name ? (
        <input
          type="hidden"
          name={props.name}
          value={selected}
          required={required}
          disabled={disabled}
        />
      ) : null}
    </FieldLabel>
  );
}

type FormTextareaProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  "className" | "onChange"
> & {
  label: string;
  onChange: (value: string) => void;
  className?: string;
  controlClassName?: string;
};

export function FormTextarea({
  label,
  onChange,
  className = "",
  controlClassName = "",
  required,
  ...props
}: FormTextareaProps) {
  return (
    <FieldLabel label={label} required={required} className={className}>
      <textarea
        className={`${FORM_CONTROL_CLASS} ${controlClassName}`.trim()}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      />
    </FieldLabel>
  );
}

type FormInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "className" | "onChange"
> & {
  label: string;
  onChange: (value: string) => void;
  className?: string;
  controlClassName?: string;
};

export function FormInput({
  label,
  onChange,
  className = "",
  controlClassName = "",
  required,
  ...props
}: FormInputProps) {
  return (
    <FieldLabel label={label} required={required} className={className}>
      <input
        className={`${FORM_CONTROL_CLASS} ${controlClassName}`.trim()}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        {...props}
      />
    </FieldLabel>
  );
}

export function FormCheckbox({
  label,
  description,
  checked,
  onChange,
  disabled,
  className = "",
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={`flex items-start gap-2 text-sm text-[var(--text)] ${className}`.trim()}
    >
      <input
        type="checkbox"
        className="mt-0.5"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="font-medium">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-[var(--text-muted)]">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}
