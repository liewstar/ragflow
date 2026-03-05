import { ButtonHTMLAttributes, PropsWithChildren } from "react";
import clsx from "clsx";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  block?: boolean;
}

const variantClassMap: Record<ButtonVariant, string> = {
  primary:
    "bg-bg-accent text-text-invert border-transparent hover:bg-[#2a3141] active:translate-y-[0.5px]",
  secondary:
    "bg-bg-subtle text-text-primary border-border-soft hover:bg-[#e8ebf0] active:translate-y-[0.5px]",
  ghost:
    "bg-transparent text-text-secondary border-transparent hover:bg-[#eceff3] hover:text-text-primary active:translate-y-[0.5px]",
  danger:
    "bg-state-error text-white border-border-soft hover:brightness-105 active:translate-y-[0.5px]",
};

export function Button({
  children,
  className,
  variant = "primary",
  loading = false,
  block = false,
  disabled,
  ...props
}: PropsWithChildren<ButtonProps>) {
  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center gap-2 h-9 px-4 rounded-xl border text-[13px] font-medium tracking-[0.01em] transition-[background-color,color,border-color,box-shadow,transform] duration-150 disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/10",
        variantClassMap[variant],
        block && "w-full",
        className,
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <span className="size-3 rounded-full border-2 border-current/40 border-t-transparent animate-spin" />}
      {children}
    </button>
  );
}
