import { useState } from "react";
import { Music } from "lucide-react";
import { cn } from "@/lib/utils";

export function Cover({ src, alt = "", className, round }: { src?: string | undefined; alt?: string; className?: string | undefined; round?: boolean | undefined }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={cn("relative shrink-0 overflow-hidden bg-fill", round ? "rounded-full" : "rounded-[10px]", className)}>
      {src && !failed ? (
        <img src={src} alt={alt} loading="lazy" draggable={false} onError={() => setFailed(true)} className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-muted-foreground">
          <Music className="size-1/3" />
        </div>
      )}
    </div>
  );
}
