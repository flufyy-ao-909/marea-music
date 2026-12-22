import type { ReactNode } from "react";
import { Loading } from "@/components/app/Status";
import { useMyProfile } from "@/lib/social/feed-queries";
import { AgeVerificationPanel } from "./AgeVerificationPanel";

// Blocks a social page until the account has a verified age. Music pages do
// not use this gate.
export function SocialAgeGate({ children }: { children: ReactNode }) {
  const profile = useMyProfile();

  if (profile.isLoading) {
    return (
      <div className="mx-auto max-w-2xl px-5 pt-8 md:px-8">
        <Loading />
      </div>
    );
  }

  if (profile.data?.age_verified_at) {
    return <>{children}</>;
  }

  return (
    <div className="mx-auto max-w-2xl px-5 pb-10 pt-6 md:px-8 md:pt-9">
      <AgeVerificationPanel profile={profile.data ?? null} />
    </div>
  );
}
