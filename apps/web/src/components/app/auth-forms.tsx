"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import { PasswordInput } from "@/components/app/password-input";
import { api, ApiError, type InvitationPreview, type User } from "@/lib/api";
import { useMe, useSignedIn } from "@/lib/auth";
import { useErrorText } from "@/lib/errors";
import { focusFirstError } from "@/lib/focus-first-error";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/misc";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3c-.3-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}

/** The page where a password is chosen, on the way to another. */
export const passwordPage = (next: string, cleared = false) => {
  const q = new URLSearchParams();
  if (cleared) q.set("cleared", "1");
  if (next !== "/app") q.set("next", next);
  return `/auth/password${q.size ? `?${q}` : ""}`;
};

/** What the next page needs to come back to where one was going, in a link. */
const withNext = (pathname: string, next: string) => (next === "/app" ? pathname : { pathname, query: { next } });

// The address typed in one of the two forms is still there in the other, or after the language
// was changed. It stays in the memory of the page.
let typed = "";

type Errors = { email?: React.ReactNode; password?: string; form?: string };
const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

export function AuthForm({ mode, next = "/app" }: { mode: "sign-in" | "sign-up"; next?: string }) {
  const t = useTranslations("auth");
  const c = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const signedIn = useSignedIn();
  const errorText = useErrorText();
  const params = useSearchParams();
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [edited, setEdited] = useState<string | null>(typed || null);
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState<{ email: string; minutes: number; link: string } | null>(null);
  const [errors, setErrors] = useState<Errors>(() => (params.get("error") === "google" ? { form: t("googleError") } : {}));
  const providers = useQuery<{ google: boolean; email?: boolean }>({ queryKey: ["providers"], queryFn: () => api.get("/auth/providers"), staleTime: 300_000 });
  // Coming from an invitation: what it is about, and the address it was sent to.
  const token = /^\/invite\/([^/?#]+)$/.exec(next)?.[1];
  const invitation = useQuery<InvitationPreview>({ queryKey: ["invite", token, ""], queryFn: () => api.get(`/reviews/invitations/${token}/preview`), enabled: !!token, retry: false }).data;
  const email = edited ?? invitation?.email ?? "";
  const links = providers.data?.email !== false;       // no e-mail link where no e-mail can be sent

  // Somebody already signed in has nothing to do here.
  const { data: me } = useMe();
  const leaving = useRef(false);
  useEffect(() => { if (me && !leaving.current) router.replace(next); }, [me, next, router]);

  const setEmail = (v: string) => { typed = v; setEdited(v); if (errors.email) setErrors({ ...errors, email: undefined }); };
  const refuse = (e: Errors) => { setErrors(e); focusFirstError(form.current); };
  const wrongEmail = () => (looksLikeEmail(email.trim()) ? undefined : t("errorEmail"));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (forgot) return void sendLink();
    const short = mode === "sign-up" ? password.length < 8 && t("errorPasswordShort") : !password && t("errorPassword");
    const wrong: Errors = { email: wrongEmail(), password: short || undefined };
    if (wrong.email || wrong.password) return refuse(wrong);
    setBusy(true);
    setErrors({});
    try {
      const user = mode === "sign-up"
        ? await api.post<User>("/auth/register", { email: email.trim(), password, name, locale })
        : await api.post<User>("/auth/login", { email: email.trim(), password });
      leaving.current = true;
      typed = "";
      signedIn(user);
      router.push(next);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === "account_exists") {
        refuse({ email: <>{t("errorAccountExists")} <Link href={withNext("/sign-in", next)} className="underline underline-offset-2">{t("signInInstead")}</Link></> });
      } else if (err instanceof ApiError && err.fields.includes("email")) refuse({ email: errorText(err) });
      else if (err instanceof ApiError && err.fields.includes("password")) refuse({ password: errorText(err) });
      else refuse({ form: errorText(err) });
    }
  }

  /** The e-mail link signs in; for a forgotten password it leads to the page that sets a new one. */
  async function sendLink() {
    const wrong = wrongEmail();
    if (wrong) return refuse({ email: wrong });
    setBusy(true);
    setErrors({});
    try {
      const to = email.trim();
      const r = await api.post<{ minutes: number; dev_link?: string }>("/auth/magic-link", { email: to, locale, next: forgot ? passwordPage(next) : next });
      if (sent) toast.success(t("sentAgain"));
      setSent({ email: to, minutes: r.minutes, link: r.dev_link ?? "" });
      if (!sent) requestAnimationFrame(() => heading.current?.focus());
    } catch (err) {
      refuse({ form: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  const failure = errors.form && <p role="alert" className="rounded-md border border-exclude/30 bg-exclude-bg px-3 py-2 text-sm font-medium text-exclude">{errors.form}</p>;
  const title = "font-display text-2xl font-semibold outline-none";
  const rule = "flex items-center gap-3 text-xs text-muted-foreground";
  const linkClass = "font-medium text-primary underline-offset-4 hover:underline";

  if (sent) {
    return (
      <div>
        <MailCheck className="size-8 text-brand-600" aria-hidden />
        <h1 ref={heading} tabIndex={-1} className={`mt-3 ${title}`}>{t("sentTitle")}</h1>
        <p className="mt-3 break-words text-sm leading-relaxed">{t("sentText", sent)}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("sentNothing")} {t("sentNew")}</p>
        {sent.link && <p className="mt-2 text-sm"><a className="underline" href={sent.link}>(dev link)</a></p>}
        <div className="mt-5 space-y-3">
          {failure}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => void sendLink()} disabled={busy}>{t("magicAgain")}</Button>
            <Button type="button" variant="ghost" onClick={() => { setSent(null); setErrors({}); }}>{t("sentOther")}</Button>
          </div>
        </div>
      </div>
    );
  }

  const emailField = (
    <Field label={t("email")} error={errors.email} hint={invitation && email === invitation.email ? t("inviteAddress") : undefined}>
      {(p) => <Input {...p} type="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />}
    </Field>
  );

  if (forgot) {
    return (
      <div>
        <h1 ref={heading} tabIndex={-1} className={title}>{t("forgotTitle")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t("forgotText")}</p>
        <form ref={form} onSubmit={submit} noValidate className="mt-6 space-y-4">
          {emailField}
          {failure}
          <Button type="submit" className="w-full" disabled={busy}>{t("forgotSend")}</Button>
        </form>
        <Button type="button" variant="ghost" className="mt-4 -ml-3" onClick={() => { setForgot(false); setErrors({}); }}><ArrowLeft aria-hidden />{t("forgotBack")}</Button>
      </div>
    );
  }

  return (
    <div>
      <h1 className={title}>{mode === "sign-in" ? t("signInTitle") : t("signUpTitle")}</h1>
      {invitation && <p className="mt-3 break-words rounded-md bg-brand-50 px-3 py-2 text-sm leading-relaxed text-brand-900">{t("inviteBanner", { title: invitation.review_title, inviter: invitation.inviter })}</p>}
      {providers.data?.google && (
        <>
          <Button type="button" variant="outline" className="mt-6 w-full" asChild>
            <a href={api.url(`/auth/google/start?next=${encodeURIComponent(next)}&locale=${locale}`)}><GoogleMark />{t("google")}</a>
          </Button>
          <div className={`my-5 ${rule}`}><Separator className="flex-1" />{t("or")}<Separator className="flex-1" /></div>
        </>
      )}
      <form ref={form} onSubmit={submit} noValidate className={providers.data?.google ? "space-y-4" : "mt-6 space-y-4"}>
        {emailField}
        <Field label={t("password")} error={errors.password} hint={mode === "sign-up" ? t("passwordHint") : undefined}>
          {(p) => <PasswordInput {...p} name="password" value={password} autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                                 onChange={(e) => { setPassword(e.target.value); if (errors.password || errors.form) setErrors({ ...errors, password: undefined, form: undefined }); }} />}
        </Field>
        {mode === "sign-in" && links && (
          <button type="button" className={`-mt-1 block rounded-sm text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:py-2 ${linkClass}`}
                  onClick={() => { setForgot(true); setErrors({}); requestAnimationFrame(() => heading.current?.focus()); }}>{t("forgot")}</button>
        )}
        {mode === "sign-up" && (
          <Field label={t("name")} hint={t("nameHint")}>{(p) => <Input {...p} name="name" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}</Field>
        )}
        {failure}
        <Button type="submit" className="w-full" disabled={busy}>{mode === "sign-in" ? c("signIn") : c("signUp")}</Button>
        {mode === "sign-up" && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t.rich("consent", {
              terms: (chunks) => <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">{chunks}</Link>,
              privacy: (chunks) => <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">{chunks}</Link>,
            })}
          </p>
        )}
      </form>
      {links && (
        <>
          <div className={`my-6 ${rule}`}><Separator className="flex-1" />{t("magicTitle")}<Separator className="flex-1" /></div>
          <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void sendLink()}>{t("magicButton")}</Button>
        </>
      )}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        {mode === "sign-in" ? t("noAccount") : t("haveAccount")}{" "}
        <Link href={withNext(mode === "sign-in" ? "/sign-up" : "/sign-in", next)} className={linkClass}>{mode === "sign-in" ? c("signUp") : c("signIn")}</Link>
      </p>
    </div>
  );
}
