"use client";

import { createContext, useCallback, useContext, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Review } from "@/lib/api";
import { onDecided } from "@/lib/decision-queue";

const Ctx = createContext<{ review: Review; refresh: () => void } | null>(null);

export function useReviewQuery(id: string) {
  return useQuery<Review>({ queryKey: ["review", id], queryFn: () => api.get(`/reviews/${id}`) });
}

export function ReviewProvider({ review, children }: { review: Review; children: React.ReactNode }) {
  const qc = useQueryClient();
  const rid = review.id;
  const refresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["review", rid] });
    qc.invalidateQueries({ queryKey: ["records", rid] });
  }, [qc, rid]);
  // A decision recorded changes the counts and the lists, whatever page of the review is open by
  // then. Of several sent in a row, the last one asks for them again.
  useEffect(() => onDecided((said) => { if (said.kind === "saved" && said.decided.rid === rid && !said.more) refresh(); }), [rid, refresh]);
  return <Ctx.Provider value={{ review, refresh }}>{children}</Ctx.Provider>;
}

export function useReview() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useReview outside ReviewProvider");
  return v;
}

export const canEdit = (role: string) => ["owner", "admin"].includes(role);
export const canReview = (role: string) => ["owner", "admin", "reviewer"].includes(role);
