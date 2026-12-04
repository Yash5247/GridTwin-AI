import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

const styles = cva(
  "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40",
  {
    variants: {
      variant: {
        primary: "bg-cyan text-ink hover:bg-white",
        quiet: "border border-white/15 bg-white/5 hover:bg-white/10",
        danger: "border border-crimson/40 bg-crimson/10 text-crimson hover:bg-crimson/20",
        ghost: "hover:bg-white/5",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

export function Button({
  className,
  variant,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof styles>) {
  return <button className={cn(styles({ variant }), className)} {...props} />;
}
