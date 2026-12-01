import { cn } from "@/lib/utils";

/**
 * The Waypoint mark: a double blaze, the two offset bars painted on a tree where a trail turns.
 * The upper bar points the way. Geometry is on a 32-unit grid and matches public/favicon.svg
 * (the same bars on a tile); keep the two in step.
 */
const LOW = { x: 6, y: 11, width: 8, height: 18 };
const HIGH = { x: 18, y: 3, width: 8, height: 18 };

export function LogoMark({
  className,
  title,
  loading,
}: {
  className?: string;
  title?: string;
  /** The bars take turns, as a progress indicator */
  loading?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("logo-mark shrink-0", loading && "is-loading", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <rect className="blaze" {...LOW} fill="currentColor" />
      <rect className="blaze fill-primary" {...HIGH} />
    </svg>
  );
}

/** Mark and wordmark. */
export function Logo({
  className,
  markClassName,
  wordClassName,
}: {
  className?: string;
  markClassName?: string;
  wordClassName?: string;
}) {
  return (
    <span className={cn("logo inline-flex items-center gap-1 text-foreground", className)}>
      <LogoMark className={cn("size-6", markClassName)} />
      <span className={cn("title-display leading-none", wordClassName)}>Waypoint</span>
    </span>
  );
}
