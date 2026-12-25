import * as SliderPrimitive from "@radix-ui/react-slider";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function Scrubber({
  value,
  max,
  onCommit,
  className,
  label,
  thick,
}: {
  value: number;
  max: number;
  onCommit: (v: number) => void;
  className?: string;
  label: string;
  thick?: boolean;
}) {
  const [drag, setDrag] = useState<number | null>(null);
  const safeMax = max > 0 ? max : 1;
  return (
    <SliderPrimitive.Root
      aria-label={label}
      className={cn(
        "group relative flex h-4 w-full touch-none select-none items-center",
        className,
      )}
      min={0}
      max={safeMax}
      step={safeMax / 1000}
      value={[Math.min(drag ?? value, safeMax)]}
      onValueChange={(v) => setDrag(v[0] ?? 0)}
      onValueCommit={(v) => {
        onCommit(v[0] ?? 0);
        setDrag(null);
      }}
    >
      <SliderPrimitive.Track
        className={cn(
          "relative w-full grow overflow-hidden rounded-full bg-foreground/[0.12] transition-[height]",
          thick ? "h-1" : "h-[3px] group-hover:h-1",
        )}
      >
        <SliderPrimitive.Range className="absolute h-full rounded-full bg-headline" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="block size-2.5 rounded-full bg-white opacity-100 shadow outline-none transition-opacity focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100" />
    </SliderPrimitive.Root>
  );
}
