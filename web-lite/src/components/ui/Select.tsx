import { SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import clsx from "clsx";

type Option = {
  label: string;
  value: string;
};

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: Option[];
}

export function Select({ options, className, ...props }: SelectProps) {
  return (
    <div className="relative">
      <select
        className={clsx(
          "h-10 w-full rounded-xl border border-border-soft bg-white pl-3 pr-12 text-sm text-text-primary outline-none appearance-none shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] focus:border-border-strong focus:ring-2 focus:ring-black/6 disabled:cursor-not-allowed disabled:bg-[#f4f5f7] disabled:text-text-muted",
          className,
        )}
        {...props}
      >
        {options.map((option) => (
          <option value={option.value} key={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
    </div>
  );
}
