import { forwardRef, type InputHTMLAttributes } from "react";

type CheckboxFieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string };

/** Checkbox with its own label, used for flags such as "Active" or "Primary contact". */
export const CheckboxField = forwardRef<HTMLInputElement, CheckboxFieldProps>(function CheckboxField(
  { id, label, ...props },
  ref,
) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
      <input
        ref={ref}
        id={id}
        type="checkbox"
        className="h-4 w-4 rounded border-zinc-300 accent-zinc-900 dark:accent-zinc-100"
        {...props}
      />
      {label}
    </label>
  );
});
