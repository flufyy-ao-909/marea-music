import { createFileRoute } from "@tanstack/react-router";
import { Globe, Users } from "lucide-react";
import { Cover } from "@/components/app/Cover";
import { EmptyState, Loading } from "@/components/app/Status";
import { MediaCard, Section, Shelf } from "@/components/app/Shelf";
import { useAuth } from "@/lib/auth/use-auth";
import { pageHead } from "@/lib/head";
import { usePeople, usePublicPlaylists } from "@/lib/social/queries";
import { UserBadges } from "@/components/social/UserBadges";

export const Route = createFileRoute("/people")({
  head: pageHead("Personas"),
  component: People,
});

function People() {
  const { user } = useAuth();
  const people = usePeople();
  const publicLists = usePublicPlaylists();

  return (
    <div className="pb-8">
      <div className="px-5 pt-6 md:px-8 md:pt-9">
        <h1 className="font-display text-[34px] font-bold tracking-[-0.045em] md:text-[46px]">
          Personas
        </h1>
        <p className="mt-1 text-[13px] text-white/45 md:text-[14px]">
          Cuentas de Marea y las listas que comparten.
        </p>
      </div>

      {people.isLoading ? (
        <Loading />
      ) : people.data?.length ? (
        <Section title="En Marea">
          <ul className="mx-5 mt-2 divide-y divide-white/[0.05] rounded-[16px] border border-white/[0.07] bg-white/[0.02] md:mx-8">
            {people.data.map((person) => (
              <li key={person.id} className="flex items-center gap-3 px-4 py-3">
                {person.avatar_url ? (
                  <Cover src={person.avatar_url} alt="" round className="size-9" />
                ) : (
                  <span className="flex size-9 items-center justify-center rounded-full bg-[linear-gradient(145deg,#c9dd93,#70864a)] text-[12px] font-bold text-[#14180e]">
                    {(person.display_name || person.username).slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-[14px] font-medium">
                      {person.display_name || person.username}
                    </span>
                    <UserBadges profile={person} limit={2} />
                  </span>
                  <span className="block truncate text-[12px] text-muted-foreground">
                    @{person.username}
                  </span>
                </span>
                {person.role === "admin" && (
                  <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent">
                    Admin
                  </span>
                )}
                {person.id === user?.id && (
                  <span className="rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
                    Tú
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Section>
      ) : (
        <div className="px-5 md:px-8">
          <EmptyState
            icon={<Users className="size-5" />}
            title="Aún no hay más cuentas"
            text="Cuando alguien se registre en Marea aparecerá aquí."
          />
        </div>
      )}

      {!!publicLists.data?.length && (
        <Section title="Listas públicas">
          <Shelf>
            {publicLists.data.map((playlist) => (
              <MediaCard
                key={playlist.id}
                link={{ to: "/shared/$id", params: { id: playlist.id } }}
                cover={playlist.cover_url ?? undefined}
                title={playlist.title}
                subtitle={`@${playlist.owner_username} · ${playlist.track_count} canciones`}
                size="lg"
              />
            ))}
          </Shelf>
        </Section>
      )}

      <p className="mt-6 flex items-center gap-2 px-5 text-[11.5px] text-muted-foreground/60 md:px-8">
        <Globe className="size-3.5" />
        Las listas privadas solo las ven las personas que invitas.
      </p>
    </div>
  );
}
