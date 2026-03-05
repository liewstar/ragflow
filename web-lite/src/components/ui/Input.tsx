import { InputHTMLAttributes } from "react";
import clsx from "clsx";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        "h-10 w-full rounded-xl border border-border-soft bg-white px-3 text-sm text-text-primary placeholder:text-text-muted/85 outline-none shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] focus:border-border-strong focus:ring-2 focus:ring-black/6 disabled:bg-[#f4f5f7] disabled:text-text-muted",
        className,
      )}
      {...props}
    />
  );
}
