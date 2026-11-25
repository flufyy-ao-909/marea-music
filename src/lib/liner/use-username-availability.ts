import { useEffect, useState } from "react";
import { usernameAvailable } from "./api";

export type UsernameStatus = "idle" | "checking" | "available" | "taken" | "error";

const USERNAME_RE = /^[a-z0-9_]{3,30}$/;

// Mirrors the desktop client's debounced availability check so the register form
// can tell people about a taken handle before submitting.
export function useUsernameAvailability(username: string, enabled: boolean): UsernameStatus {
  const candidate = username.trim().toLowerCase();
  const valid = USERNAME_RE.test(candidate);
  const [result, setResult] = useState<{ name: string; status: UsernameStatus }>({
    name: "",
    status: "idle",
  });

  useEffect(() => {
    if (!enabled || !valid) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      setResult({ name: candidate, status: "checking" });
      usernameAvailable(candidate)
        .then((answer) => {
          if (cancelled) return;
          setResult({
            name: candidate,
            status: answer.valid === false || !answer.available ? "taken" : "available",
          });
        })
        .catch(() => {
          if (!cancelled) setResult({ name: candidate, status: "error" });
        });
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [candidate, enabled, valid]);

  if (!enabled || !valid) return "idle";
  if (result.name !== candidate) return "checking";
  return result.status;
}
