import { Fragment } from "react";
import { Link } from "@tanstack/react-router";
import type { Track } from "@/lib/music/model";

export function ArtistLinks({ track, className }: { track: Track; className?: string }) {
  const list = track.artistList?.length ? track.artistList : [{ name: track.artists }];
  return (
    <span className={className}>
      {list.map((a, i) => (
        <Fragment key={`${a.name}-${i}`}>
          {i > 0 && ", "}
          {a.id && a.id !== "unknown" ? (
            <Link
              to="/artist/$id"
              params={{ id: a.id }}
              onClick={(e) => e.stopPropagation()}
              className="hover:text-foreground hover:underline"
            >
              {a.name}
            </Link>
          ) : (
            a.name
          )}
        </Fragment>
      ))}
    </span>
  );
}
