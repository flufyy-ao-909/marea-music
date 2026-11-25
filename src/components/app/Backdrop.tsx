import { useEffect } from "react";
import { setUi, useUi } from "@/lib/ui-state";

// Content is the colour: the current page's cover tints the whole window, like desktop.
export function useBackdrop(url: string | undefined) {
  useEffect(() => {
    if (url) setUi({ backdrop: url });
  }, [url]);
}

export function PageBackdrop() {
  const url = useUi((s) => s.backdrop);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="liner-backdrop absolute inset-0" />
      {url && (
        <img
          key={url}
          src={url}
          alt=""
          className="absolute inset-0 size-full scale-125 object-cover opacity-45 blur-[70px] saturate-150 animate-in fade-in duration-700"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-background/60 to-background" />
    </div>
  );
}
