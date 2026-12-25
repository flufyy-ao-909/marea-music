import type { ReactNode } from "react";
import { CloudOff } from "lucide-react";
import { useT } from "@/lib/i18n";

export function Loading({ rows = 6 }: { rows?: number }) {
  const t = useT();
  return (
    <div className="px-5 py-8 md:px-8" aria-label={t("common.loading")} role="status">
      <div className="h-3 w-24 animate-pulse rounded-full bg-foreground/[0.07]" />
      <div className="mt-6 space-y-2.5">
        {Array.from({ length: rows }, (_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 rounded-[14px] border border-foreground/[0.04] bg-foreground/[0.02] px-3 py-2.5"
          >
            <div className="size-11 shrink-0 animate-pulse rounded-[9px] bg-foreground/[0.07]" />
            <div className="min-w-0 flex-1 space-y-2">
              <div
                className="h-3 animate-pulse rounded-full bg-foreground/[0.07]"
                style={{ width: `${52 + ((index * 13) % 34)}%` }}
              />
              <div className="h-2.5 w-1/3 animate-pulse rounded-full bg-foreground/[0.045]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="mx-5 mt-6 flex flex-col items-center rounded-[20px] border border-dashed border-foreground/[0.08] bg-foreground/[0.015] px-6 py-10 text-center md:mx-8">
      <span className="flex size-11 items-center justify-center rounded-full bg-fill text-muted-foreground">
        {icon}
      </span>
      <p className="mt-3 text-[15px] font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Failed({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-col items-center px-5 py-16 text-center md:px-8">
      <span className="flex size-12 items-center justify-center rounded-full bg-fill text-muted-foreground">
        <CloudOff className="size-5" />
      </span>
      <p className="mt-4 text-[15px] font-medium">{t("status.failed")}</p>
      <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-muted-foreground">
        {t("status.failedText")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 h-10 rounded-[11px] bg-foreground px-4 text-[13px] font-semibold text-background transition-transform active:scale-[0.98]"
      >
        {t("common.retry")}
      </button>
    </div>
  );
}
