import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, MessageSquare, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { Cover } from "@/components/app/Cover";
import { UserAvatar } from "@/components/app/UserAvatar";
import { EmptyState, Loading } from "@/components/app/Status";
import { pageHead } from "@/lib/head";
import { useAuth } from "@/lib/auth/use-auth";
import { cn } from "@/lib/utils";
import { findPerson } from "@/lib/social/stories";
import { UserBadges } from "@/components/social/UserBadges";
import { SocialAgeGate } from "@/components/verification/SocialAgeGate";
import {
  useConversations,
  useMarkThreadRead,
  useSendMessage,
  useThread,
} from "@/lib/social/story-queries";

export const Route = createFileRoute("/messages")({
  head: pageHead("Mensajes"),
  component: MessagesGated,
});

function MessagesGated() {
  return (
    <SocialAgeGate>
      <Messages />
    </SocialAgeGate>
  );
}

interface Partner {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  badges: string[];
  featuredBadge: string | null;
}

function timeAgo(value: string) {
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return "ahora";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.round(hours / 24)} d`;
}

function Messages() {
  const { user } = useAuth();
  const conversations = useConversations();
  const [partner, setPartner] = useState<Partner | null>(null);
  const [draft, setDraft] = useState("");
  const [handle, setHandle] = useState("");
  const [looking, setLooking] = useState(false);
  const thread = useThread(partner?.id ?? null);
  const send = useSendMessage(partner?.id ?? null);
  const markRead = useMarkThreadRead();
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (partner && thread.data?.length) markRead.mutate(partner.id);
    // Only when the thread changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [partner?.id, thread.data?.length]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread.data?.length]);

  const openByHandle = async () => {
    const clean = handle.trim().replace(/^@/, "");
    if (!clean) return;
    setLooking(true);
    try {
      const person = await findPerson(clean);
      if (!person) {
        toast.error("No existe ningún usuario con ese nombre.");
        return;
      }
      if (person.id === user?.id) {
        toast.info("Ese usuario eres tú.");
        return;
      }
      setPartner({
        id: person.id,
        username: person.username,
        displayName: person.display_name,
        avatarUrl: person.avatar_url,
        badges: person.badges ?? [],
        featuredBadge: person.featured_badge ?? null,
      });
      setHandle("");
    } catch {
      toast.error("No se pudo buscar ese usuario.");
    } finally {
      setLooking(false);
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-3xl flex-col pb-4">
      <div className="px-5 pt-6 md:px-8 md:pt-9">
        <h1 className="font-display text-[34px] font-bold tracking-[-0.045em] md:text-[46px]">
          Mensajes
        </h1>
        <p className="mt-1 text-[13px] text-foreground/45 md:text-[14px]">
          Habla con la gente de Marea.
        </p>
      </div>

      <div className="mt-5 grid min-h-0 flex-1 gap-4 px-5 md:grid-cols-[260px_1fr] md:px-8">
        <div className={cn("min-h-0", partner && "hidden md:block")}>
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void openByHandle();
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={handle}
                onChange={(event) => setHandle(event.target.value)}
                placeholder="@usuario"
                className="h-10 w-full rounded-[10px] border border-foreground/10 bg-foreground/[0.04] pl-9 pr-3 text-[13.5px] outline-none placeholder:text-muted-foreground/60"
              />
            </div>
            <button
              type="submit"
              disabled={looking || !handle.trim()}
              className="inline-flex h-10 items-center justify-center rounded-[10px] bg-foreground/[0.07] px-3 text-[13px] font-semibold disabled:opacity-40"
            >
              {looking ? <Loader2 className="size-4 animate-spin" /> : "Abrir"}
            </button>
          </form>

          <div className="mt-3 space-y-1">
            {conversations.isLoading ? (
              <Loading />
            ) : conversations.data?.length ? (
              conversations.data.map((conversation) => (
                <button
                  key={conversation.userId}
                  type="button"
                  onClick={() =>
                    setPartner({
                      id: conversation.userId,
                      username: conversation.username,
                      displayName: conversation.displayName,
                      avatarUrl: conversation.avatarUrl,
                      badges: conversation.badges,
                      featuredBadge: conversation.featuredBadge,
                    })
                  }
                  className={cn(
                    "flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-left transition-colors hover:bg-foreground/[0.05]",
                    partner?.id === conversation.userId && "bg-foreground/[0.07]",
                  )}
                >
                  <UserAvatar
                    src={conversation.avatarUrl}
                    name={conversation.displayName || conversation.username}
                    className="size-9 text-[12px]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-[13.5px] font-semibold">
                          {conversation.displayName}
                        </span>
                        <UserBadges
                          profile={{
                            badges: conversation.badges,
                            featured_badge: conversation.featuredBadge,
                          }}
                          limit={1}
                        />
                      </span>
                      <span className="shrink-0 text-[10.5px] text-muted-foreground">
                        {timeAgo(conversation.lastAt)}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[11.5px] text-muted-foreground">
                        {conversation.lastFromMe ? "Tú: " : ""}
                        {conversation.lastBody}
                      </span>
                      {conversation.unread > 0 && (
                        <span className="ml-auto flex size-[18px] shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-bold text-background">
                          {conversation.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <p className="px-2 py-6 text-[12.5px] leading-relaxed text-muted-foreground">
                Sin conversaciones. Busca a alguien por su @usuario para empezar.
              </p>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-col rounded-[16px] border border-foreground/[0.07] bg-foreground/[0.02]">
          {partner ? (
            <>
              <div className="flex items-center gap-2 border-b border-foreground/[0.06] px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => setPartner(null)}
                  aria-label="Volver"
                  className="inline-flex size-8 items-center justify-center rounded-[8px] text-muted-foreground hover:text-foreground md:hidden"
                >
                  <ArrowLeft className="size-4" />
                </button>
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <Link
                    to="/u/$username"
                    params={{ username: partner.username }}
                    className="truncate text-[13.5px] font-semibold hover:underline"
                  >
                    {partner.displayName || partner.username}
                  </Link>
                  <UserBadges
                    profile={{
                      badges: partner.badges,
                      featured_badge: partner.featuredBadge,
                    }}
                    limit={2}
                  />
                  <span className="truncate text-[11.5px] text-muted-foreground">
                    @{partner.username}
                  </span>
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3">
                {thread.isLoading ? (
                  <Loading />
                ) : thread.data?.length ? (
                  thread.data.map((message) => {
                    const mine = message.sender_id === user?.id;
                    return (
                      <div
                        key={message.id}
                        className={cn("flex", mine ? "justify-end" : "justify-start")}
                      >
                        <div
                          className={cn(
                            "max-w-[78%] rounded-[14px] px-3 py-2 text-[13.5px] leading-relaxed",
                            mine ? "bg-headline text-background" : "bg-foreground/[0.07] text-foreground/90",
                          )}
                        >
                          {message.body}
                          <span
                            className={cn(
                              "mt-1 block text-right text-[10px]",
                              mine ? "text-background/60" : "text-foreground/40",
                            )}
                          >
                            {timeAgo(message.created_at)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="py-8 text-center text-[12.5px] text-muted-foreground">
                    Todavía no hay mensajes. Escribe el primero.
                  </p>
                )}
                <div ref={endRef} />
              </div>

              <form
                className="flex items-center gap-2 border-t border-foreground/[0.06] p-2.5"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!draft.trim()) return;
                  send.mutate(draft, { onSuccess: () => setDraft("") });
                }}
              >
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  maxLength={1000}
                  placeholder="Escribe un mensaje…"
                  className="h-10 min-w-0 flex-1 rounded-[10px] border border-foreground/10 bg-foreground/[0.04] px-3 text-[13.5px] outline-none placeholder:text-muted-foreground/60"
                />
                <button
                  type="submit"
                  disabled={send.isPending || !draft.trim()}
                  aria-label="Enviar"
                  className="inline-flex size-10 items-center justify-center rounded-[10px] bg-headline text-background disabled:opacity-40"
                >
                  {send.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Send className="size-4" />
                  )}
                </button>
              </form>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={<MessageSquare className="size-5" />}
                title="Tus mensajes"
                text="Elige una conversación o busca a alguien por su @usuario."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
