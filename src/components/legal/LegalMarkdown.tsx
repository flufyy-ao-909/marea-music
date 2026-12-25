import { Fragment, useMemo, type ReactNode } from "react";

type Block =
  | { kind: "h1" | "h2" | "h3"; text: string }
  | { kind: "p"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "ul" | "ol"; items: string[] }
  | { kind: "hr" };

const LINK = /^\[([^\]]+)\]\(([^)]+)\)$/;

function inline(text: string): ReactNode[] {
  // Local regex: `inline()` recurses for link labels, so shared `lastIndex` state is unsafe.
  const pattern = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\)|`[^`]+`)/g;
  const out: ReactNode[] = [];
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null = pattern.exec(text);
  while (match) {
    const token = match[0];
    if (match.index > last) {
      out.push(<Fragment key={key++}>{text.slice(last, match.index)}</Fragment>);
    }
    if (token.startsWith("**")) {
      out.push(
        <strong key={key++} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`")) {
      out.push(
        <code
          key={key++}
          className="rounded bg-foreground/[0.07] px-1.5 py-0.5 font-mono text-[0.86em] text-foreground"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      const link = LINK.exec(token);
      const label = link?.[1] ?? token;
      const href = link?.[2] ?? "#";
      const external = /^https?:\/\//.test(href);
      out.push(
        <a
          key={key++}
          href={href}
          {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
          className="font-medium text-accent underline decoration-accent/35 underline-offset-[3px] transition-colors hover:decoration-accent"
        >
          {inline(label)}
        </a>,
      );
    }
    last = match.index + token.length;
    match = pattern.exec(text);
  }
  if (last < text.length) out.push(<Fragment key={key++}>{text.slice(last)}</Fragment>);
  return out;
}

function parseLegalMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { kind: "ul" | "ol"; items: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ kind: "p", text: paragraph.join(" ") });
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      blocks.push(list);
      list = null;
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }
    if (/^-{3,}$/.test(line)) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "hr" });
      continue;
    }
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1]?.length ?? 1;
      blocks.push({
        kind: level === 1 ? "h1" : level === 2 ? "h2" : "h3",
        text: heading[2] ?? "",
      });
      continue;
    }
    if (line.startsWith("> ")) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "quote", text: line.slice(2) });
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      flushParagraph();
      if (!list || list.kind !== "ul") {
        flushList();
        list = { kind: "ul", items: [] };
      }
      list.items.push(bullet[1] ?? "");
      continue;
    }
    const ordered = /^\d+[.)]\s+(.+)$/.exec(line);
    if (ordered) {
      flushParagraph();
      if (!list || list.kind !== "ol") {
        flushList();
        list = { kind: "ol", items: [] };
      }
      list.items.push(ordered[1] ?? "");
      continue;
    }
    if (list) {
      const index = list.items.length - 1;
      list.items[index] = `${list.items[index] ?? ""} ${line}`;
      continue;
    }
    paragraph.push(line);
  }
  flushParagraph();
  flushList();
  return blocks;
}

export function LegalMarkdown({ source }: { source: string }) {
  const blocks = useMemo(() => parseLegalMarkdown(source), [source]);

  return (
    <div>
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "h1":
            return (
              <h1
                key={index}
                className="text-balance font-display text-[32px] font-bold leading-[1.05] tracking-[-0.035em] text-foreground md:text-[42px]"
              >
                {inline(block.text)}
              </h1>
            );
          case "h2":
            return (
              <h2
                key={index}
                className="mt-9 border-t border-foreground/[0.07] pt-7 text-[19px] font-semibold tracking-[-0.02em] text-foreground md:text-[21px]"
              >
                {inline(block.text)}
              </h2>
            );
          case "h3":
            return (
              <h3
                key={index}
                className="mt-7 text-[16px] font-semibold tracking-[-0.01em] text-foreground"
              >
                {inline(block.text)}
              </h3>
            );
          case "p":
            return (
              <p key={index} className="mt-4 text-[14.5px] leading-[1.75] text-muted-foreground">
                {inline(block.text)}
              </p>
            );
          case "quote":
            return (
              <blockquote
                key={index}
                className="mt-5 rounded-[14px] border border-accent/20 bg-accent/[0.06] px-4 py-3 text-[13.5px] leading-relaxed text-foreground/85"
              >
                {inline(block.text)}
              </blockquote>
            );
          case "ul":
            return (
              <ul key={index} className="mt-4 space-y-2.5">
                {block.items.map((item, itemIndex) => (
                  <li
                    key={itemIndex}
                    className="flex gap-3 text-[14.5px] leading-[1.7] text-muted-foreground"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-[9px] size-1.5 shrink-0 rounded-full bg-accent/70"
                    />
                    <span>{inline(item)}</span>
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol
                key={index}
                className="mt-4 list-decimal space-y-2.5 pl-5 text-[14.5px] leading-[1.7] text-muted-foreground marker:text-accent/80"
              >
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{inline(item)}</li>
                ))}
              </ol>
            );
          case "hr":
            return <hr key={index} className="my-8 border-foreground/[0.07]" />;
          default:
            return null;
        }
      })}
    </div>
  );
}
