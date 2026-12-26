"use client";

import { useCallback } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";

// The fields of the API's forms that have a sentence of their own when they are refused.
const FIELDS = ["email", "password", "title", "key", "name"];

/** What went wrong, in the reader's language and with what to do about it: from the code of the
 *  refusal when it has one, else from its status. Never the English text of the API. */
export function useErrorText(): (e: unknown) => string {
  const t = useTranslations("apiErrors");
  return useCallback((e: unknown) => {
    if (!(e instanceof ApiError)) return t("unknown");
    if (e.code && t.has(e.code as "unknown")) return t(e.code as "unknown", e.params as never);
    const field = e.fields.find((f) => FIELDS.includes(f));
    if (field) return t(`field_${field}` as "unknown");
    if (e.status === 401) return t("not_signed_in");
    if (e.status === 403) return t("forbidden");
    if (e.status === 404) return t("missing");
    if (e.status === 413) return t("file_too_large_any");
    if (e.status === 422) return t("invalid");
    if (e.status >= 500) return t("server");
    return t("unknown");
  }, [t]);
}

/** Shows an error for as long as it takes to read. A session that has expired says so in a dialog
 *  of its own (SessionExpired), so it is not repeated here. */
export function useErrorToast(): (e: unknown) => void {
  const text = useErrorText();
  return useCallback((e: unknown) => {
    if (e instanceof ApiError && e.code === "not_signed_in") return;
    toast.error(text(e), { duration: 10_000 });
  }, [text]);
}
