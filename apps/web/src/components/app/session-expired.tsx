"use client";

import { useCallback, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Link, usePathname } from "@/i18n/navigation";
import { api, type User } from "@/lib/api";
import { setSessionExpired, useSessionExpired } from "@/lib/session";

/** Over a page whose session has expired. Signing in again in another tab brings the page back as
 *  it was: coming back to it, or to its window, checks the session and closes the dialog. */
export function SessionExpired() {
  const t = useTranslations("common.session");
  const expired = useSessionExpired();
  const pathname = usePathname();
  const qc = useQueryClient();
  const check = useCallback(async () => {
    try {
      qc.setQueryData(["me"], await api.get<User>("/auth/me"));
    } catch { return; }
    setSessionExpired(false);
    toast.success(t("back"));
    // What failed while nobody was signed in is asked again.
    void qc.invalidateQueries();
  }, [qc, t]);
  useEffect(() => {
    if (!expired) return undefined;
    const onBack = () => { if (document.visibilityState === "visible") void check(); };
    window.addEventListener("focus", onBack);
    document.addEventListener("visibilitychange", onBack);
    return () => { window.removeEventListener("focus", onBack); document.removeEventListener("visibilitychange", onBack); };
  }, [expired, check]);
  const signIn = { pathname: "/sign-in", query: { next: pathname } } as const;
  return (
    <Dialog open={expired} onOpenChange={(o) => { if (!o) setSessionExpired(false); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("text")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" asChild><Link href={signIn} onClick={() => { setSessionExpired(false); qc.setQueryData(["me"], null); }}>{t("here")}</Link></Button>
          <Button asChild><Link href={signIn} target="_blank">{t("newTab")}</Link></Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
