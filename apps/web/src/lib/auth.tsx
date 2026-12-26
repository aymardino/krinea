"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, type User } from "@/lib/api";
import { setSessionExpired, signedIn } from "@/lib/session";

/** The user signed in, or null. A session that ends while a page is open does not turn into null,
 *  which would send the page away with what is written in it: SessionExpired takes over. */
export function useMe() {
  const qc = useQueryClient();
  return useQuery<User | null>({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api.get<User>("/auth/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          const before = qc.getQueryData<User | null>(["me"]);
          if (!before) return null;
          setSessionExpired(true);
          return before;
        }
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

/** To be called with the answer of a sign-in or a sign-up, before the page changes: the application
 *  then knows at once who is there. (Asking again is not enough: until the answer comes, the
 *  "nobody" read by the public pages would send a new user back to an empty sign-in form.) */
export function useSignedIn() {
  const qc = useQueryClient();
  return useCallback((user: User) => {
    qc.clear();
    signedIn(user.id);
    qc.setQueryData(["me"], user);
  }, [qc]);
}

export function useSignOut() {
  const qc = useQueryClient();
  return async () => {
    await api.post("/auth/logout");
    qc.setQueryData(["me"], null);
    qc.clear();
  };
}
