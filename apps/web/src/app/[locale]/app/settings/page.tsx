"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Link } from "@/i18n/navigation";
import { PasswordInput } from "@/components/app/password-input";
import { SaveBar } from "@/components/app/save-bar";
import { api, type Usage, type User } from "@/lib/api";
import { useMe } from "@/lib/auth";
import { useErrorText, useErrorToast } from "@/lib/errors";
import { focusFirstError } from "@/lib/focus-first-error";
import { guideHref } from "@/lib/guide";
import { useTitle } from "@/lib/use-title";
import { useUnsaved } from "@/lib/use-unsaved";
import { formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LoadError, loadFailed } from "@/components/ui/load-error";
import { PageHeader, Progress, Skeleton } from "@/components/ui/misc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type KeyRow = { provider: string; masked: string; created_at: string };
const PROVIDERS = [["claude", "Anthropic (Claude)", "sk-ant-…"], ["gemini", "Google (Gemini)", "AIza…"], ["deepseek", "DeepSeek", "sk-…"]] as const;
const PLANS: { [k: string]: "planFree" | "planPro" | "planInstitution" } = { free: "planFree", pro: "planPro", institution: "planInstitution" };

export default function UserSettingsPage() {
  const t = useTranslations("userSettings");
  const { data: me } = useMe();
  useTitle(t("title"));
  if (!me) return null;                       // the shell shows what it is waiting for
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 pb-28 pt-8 sm:px-6">
      <PageHeader title={t("title")} description={<span className="[overflow-wrap:anywhere]">{me.email}</span>} actions={PLANS[me.plan] && <Badge variant="brand">{t(PLANS[me.plan])}</Badge>} />
      <Profile me={me} />
      <Password me={me} />
      <Keys />
      <UsageCard />
      <Card>
        <CardHeader><CardTitle>{t("leave")}</CardTitle></CardHeader>
        <CardContent>
          <p className="max-w-[70ch] text-sm leading-relaxed [overflow-wrap:anywhere]">
            {t.rich("leaveText", { email: me.email, contact: (chunks) => <Link href="/contact" className="font-medium text-primary underline underline-offset-2">{chunks}</Link> })}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function Profile({ me }: { me: User }) {
  const t = useTranslations("userSettings");
  const c = useTranslations("common");
  const qc = useQueryClient();
  const onError = useErrorToast();
  const ask = useConfirm();
  const saved = { name: me.name, locale: me.locale };
  const [form, setForm] = useState(saved);
  const dirty = form.name.trim() !== saved.name || form.locale !== saved.locale;
  const save = useMutation({
    mutationFn: () => api.patch<User>("/auth/me", { name: form.name.trim(), locale: form.locale }),
    onSuccess: (user) => { qc.setQueryData(["me"], user); setForm({ name: user.name, locale: user.locale }); toast.success(c("saved")); },
    onError,
  });
  useUnsaved(dirty, ask.open);
  return (
    <Card>
      <CardHeader><CardTitle>{t("profile")}</CardTitle></CardHeader>
      <CardContent>
        <form className="grid max-w-xl gap-5" onSubmit={(e) => { e.preventDefault(); if (dirty) save.mutate(); }}>
          <Field label={t("name")} hint={t("nameHint")}>{(p) => <Input {...p} maxLength={200} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
          <Field label={t("locale")}>
            {(p) => (
              <Select value={form.locale} onValueChange={(locale) => setForm({ ...form, locale })}>
                <SelectTrigger {...p} className="max-w-60"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="en" lang="en">English</SelectItem><SelectItem value="fr" lang="fr">Français</SelectItem></SelectContent>
              </Select>
            )}
          </Field>
          <button type="submit" hidden />
        </form>
      </CardContent>
      <SaveBar className="bottom-0" dirty={dirty} busy={save.isPending} where={t("profile")} onSave={() => save.mutate()} onCancel={() => setForm(saved)} />
      {ask.dialog}
    </Card>
  );
}

function Password({ me }: { me: User }) {
  const t = useTranslations("userSettings");
  const a = useTranslations("auth");
  const qc = useQueryClient();
  const errorText = useErrorText();
  const form = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.patch<User>("/auth/me", { password }),
    onSuccess: (user) => { qc.setQueryData(["me"], user); setPassword(""); toast.success(t("passwordSaved")); },
    onError: (e) => { setError(errorText(e)); focusFirstError(form.current); },
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) { setError(a("errorPasswordShort")); return focusFirstError(form.current); }
    save.mutate();
  };
  return (
    <Card id="password" className="scroll-mt-20">
      <CardHeader><CardTitle>{t("password")}</CardTitle><CardDescription className="max-w-[70ch]">{me.has_password ? t("passwordSet") : t("passwordNone")}</CardDescription></CardHeader>
      <CardContent>
        <form ref={form} onSubmit={submit} noValidate className="grid max-w-sm gap-4">
          <input type="email" autoComplete="username" value={me.email} readOnly hidden />
          <Field label={t("newPassword")} hint={a("passwordHint")} error={error}>
            {(p) => <PasswordInput {...p} autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} />}
          </Field>
          <div><Button type="submit" variant="outline" disabled={save.isPending}>{me.has_password ? t("changePassword") : t("setPassword")}</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

function Keys() {
  const t = useTranslations("userSettings");
  const qc = useQueryClient();
  const errorText = useErrorText();
  const onError = useErrorToast();
  const ask = useConfirm();
  const keys = useQuery<KeyRow[]>({ queryKey: ["keys"], queryFn: () => api.get("/auth/keys") });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: ({ p }: { p: string; label: string }) => api.put(`/auth/keys/${p}`, { key: draft[p] }),
    onSuccess: (_d, { p, label }) => { void qc.invalidateQueries({ queryKey: ["keys"] }); setDraft((d) => ({ ...d, [p]: "" })); toast.success(t("keySaved", { provider: label })); },
    onError: (e, { p }) => setErrors((x) => ({ ...x, [p]: errorText(e) })),
  });
  const remove = (p: string, label: string) => ask.open({
    title: t("removeKeyTitle", { provider: label }), description: t("removeKeyText", { provider: label }), action: t("removeKeyAction"), destructive: true,
    onConfirm: async () => {
      try {
        await api.delete(`/auth/keys/${p}`);
        await qc.invalidateQueries({ queryKey: ["keys"] });
        toast.success(t("keyRemoved", { provider: label }));
      } catch (e) { onError(e); }
    },
  });
  const have = new Map((keys.data ?? []).map((k) => [k.provider, k]));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("aiKeys")}</CardTitle>
        <CardDescription className="max-w-[70ch]">{t("aiKeysText")} <Link href={guideHref("ai")} target="_blank" className="font-medium text-primary underline underline-offset-2">{t("aiKeysGuide")}</Link></CardDescription>
      </CardHeader>
      <CardContent>
        {loadFailed(keys) ? <LoadError query={keys} /> : !keys.data ? <Skeleton className="h-40" /> : (
          <ul className="divide-y divide-border">
            {PROVIDERS.map(([p, label, example]) => {
              const k = have.get(p);
              return (
                <li key={p} className="py-4 first:pt-0 last:pb-0">
                  {k ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <p className="min-w-40 text-sm font-medium">{label}</p>
                      <code className="rounded bg-muted px-2 py-1 text-xs">{k.masked}</code>
                      <Button size="sm" variant="ghost" className="ml-auto text-exclude" aria-label={t("removeKeyOne", { provider: label })} onClick={() => remove(p, label)}>{t("removeKey")}</Button>
                    </div>
                  ) : (
                    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if ((draft[p] ?? "").trim()) save.mutate({ p, label }); }}>
                      <Field label={t("keyLabel", { provider: label })} error={errors[p]} className="min-w-0 flex-1 basis-56">
                        {(f) => <Input {...f} type="password" autoComplete="off" spellCheck={false} placeholder={example} value={draft[p] ?? ""}
                                       onChange={(e) => { setDraft({ ...draft, [p]: e.target.value }); setErrors({ ...errors, [p]: "" }); }} />}
                      </Field>
                      <Button type="submit" variant="outline" disabled={!(draft[p] ?? "").trim() || save.isPending}>{t("addKey")}</Button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {ask.dialog}
      </CardContent>
    </Card>
  );
}

function UsageCard() {
  const t = useTranslations("userSettings");
  const locale = useLocale();
  const { data: u } = useQuery<Usage>({ queryKey: ["usage"], queryFn: () => api.get("/auth/usage") });
  if (!u) return null;
  const month = new Date(`${u.month}-15T00:00:00Z`).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" });
  const num = (n: number) => formatNumber(n, locale);
  return (
    <Card>
      <CardHeader><CardTitle>{t("usage", { month })}</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-sm">
        {u.included_budget > 0 && (
          <div>
            <p className="flex flex-wrap justify-between gap-x-3"><span>{t("included")}</span><span className="tabular-nums text-muted-foreground">{t("includedOf", { used: num(u.included_used), budget: num(u.included_budget) })}</span></p>
            <Progress className="mt-2" aria-label={t("included")} value={Math.min(100, Math.round((u.included_used / u.included_budget) * 100))} tone="amber" />
          </div>
        )}
        {u.own_key_tokens > 0 || u.included_budget > 0
          ? <p className="flex flex-wrap justify-between gap-x-3"><span>{t("ownKey")}</span><span className="tabular-nums text-muted-foreground">{t("tokens", { n: num(u.own_key_tokens) })}</span></p>
          : <p className="text-muted-foreground">{t("usageNone")}</p>}
      </CardContent>
    </Card>
  );
}
