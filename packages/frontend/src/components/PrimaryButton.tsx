import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "danger";

interface PrimaryButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const variantClass: Record<Variant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  danger: "btn-danger",
};

export default function PrimaryButton({
  variant = "primary",
  className,
  ...props
}: PrimaryButtonProps) {
  const classes = ["btn", variantClass[variant], className].filter(Boolean).join(" ");
  return <button className={classes} {...props} />;
}
