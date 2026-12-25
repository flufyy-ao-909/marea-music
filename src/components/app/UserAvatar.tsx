import { Cover } from "./Cover";
import { cn } from "@/lib/utils";

/**
 * One avatar for the whole app: the profile picture when the person has one and
 * the classic accent-coloured initial only when they have not uploaded it yet.
 *
 * `className` carries the size, exactly like a plain `<Cover>` used to, so the
 * surrounding rings and layout keep working unchanged.
 */
export function UserAvatar({
  src,
  name,
  accent,
  alt = "",
  className,
}: {
  src?: string | null;
  name?: string | null;
  accent?: string | null;
  alt?: string;
  className?: string;
}) {
  const label = (name ?? "").trim();
  const initial = label ? label.slice(0, 1).toUpperCase() : "?";

  if (src) {
    return <Cover src={src} alt={alt} round className={cn("object-cover", className)} />;
  }

  return (
    <span
      aria-hidden
      className={cn(
        "flex items-center justify-center rounded-full bg-[linear-gradient(145deg,#c9dd93,#70864a)] font-bold text-background",
        className,
      )}
      style={
        accent ? { backgroundImage: `linear-gradient(145deg, ${accent}, #70864a)` } : undefined
      }
    >
      {initial}
    </span>
  );
}
