"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, ExternalLink, Pencil, Quote, TextSearch, Undo2 } from "lucide-react";
import type { ExtractionCheck, Field } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Found } from "./quotes";
import { asOption, blank, choices, looseKey, webLink } from "./rules";

/** The id of the control of a field: what its label, the notices and the "next point" button reach. */
export const controlId = (name: string) => `field-${name}`;

/** A value as it is read: yes and no in the reader's language. */
export function useDisplay() {
  const c = useTranslations("common");
  return (f: Field | undefined, value: string) => (f?.kind === "yesno" && value === "yes" ? c("yes") : f?.kind === "yesno" && value === "no" ? c("no") : value);
}

type Aria = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

function Control({ f, value, onChange, aria }: { f: Field; value: string; onChange: (v: string) => void; aria: Aria }) {
  const t = useTranslations("review.extraction");
  const display = useDisplay();
  if (f.kind === "enum" || f.kind === "yesno") {
    const options = f.kind === "yesno" ? ["yes", "no"] : f.options;
    // An answer that is no option stays visible, to be kept or replaced.
    const chosen = value ? asOption(options, value) : "";
    const offList = chosen !== "" && !options.includes(chosen);
    return (
      <Select value={chosen || "__none"} onValueChange={(v) => onChange(v === "__none" ? "" : v)}>
        <SelectTrigger {...aria} className={cn("h-auto min-h-9 whitespace-normal text-left", offList && "text-maybe-ink", !chosen && "text-muted-foreground")}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="__none">{t("noAnswer")}</SelectItem>
          {offList && <SelectItem value={chosen}>{t("offList", { value: chosen })}</SelectItem>}
          {options.map((o) => <SelectItem key={o} value={o}>{display(f, o)}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  }
  if (f.kind === "multi") {
    const chosen = choices(value, f.options);
    const boxes = [...f.options.map((o) => ({ o, listed: true })), ...chosen.filter((x) => !f.options.includes(x)).map((o) => ({ o, listed: false }))];
    return (
      <div role="group" aria-labelledby={`${aria.id}-label`} aria-describedby={aria["aria-describedby"]} className="flex flex-wrap gap-x-4 rounded-md border border-input px-3 py-1">
        {boxes.map(({ o, listed }, i) => (
          <label key={o} className={cn("inline-flex min-h-8 items-center gap-2 text-sm pointer-coarse:min-h-11", !listed && "text-maybe-ink")}>
            <Checkbox id={i === 0 ? aria.id : undefined} checked={chosen.includes(o)}
                      onCheckedChange={(on) => onChange((on ? [...chosen, o] : chosen.filter((x) => x !== o)).join(", "))} />
            {listed ? o : t("offList", { value: o })}
          </label>
        ))}
      </div>
    );
  }
  // What the AI writes is rarely as short as its field: the box grows with its text, so that a
  // value is always read whole. A short text stays on one line.
  const lines = f.kind === "sentences" || f.kind === "list";
  if (lines || f.kind === "text") {
    return (
      <Textarea {...aria} rows={lines ? 2 : 1} value={value} className={cn("field-sizing-content resize-y", lines ? "min-h-15" : "min-h-9 py-1.5 pointer-coarse:min-h-11 pointer-coarse:py-2.5")}
                onChange={(e) => onChange(lines ? e.target.value : e.target.value.replace(/\s*\n\s*/g, " "))}
                onKeyDown={(e) => { if (!lines && e.key === "Enter" && !e.ctrlKey && !e.metaKey) e.preventDefault(); }} />
    );
  }
  return <Input {...aria} inputMode={f.kind === "year" ? "numeric" : f.kind === "number" ? "decimal" : undefined} value={value} onChange={(e) => onChange(e.target.value)} />;
}

/** The words the value was taken from, and the way to their place in the text of the paper. */
function QuoteBlock({ label, quote, found, about, onShow }: { label: string; quote: string; found: Found | null | undefined; about?: string; onShow: () => void }) {
  const t = useTranslations("review.extraction");
  return (
    <div className="rounded-md bg-muted px-3 py-2.5 text-sm leading-relaxed">
      <p className="flex gap-2"><Quote className="mt-1 size-3.5 shrink-0 text-muted-foreground" aria-hidden /><span className="min-w-0 break-words"><span className="sr-only">{t("quoteOf", { field: label })} </span>{quote}</span></p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 pl-[1.375rem] text-xs">
        {about && <span className="text-muted-foreground">{t("quoteFor", { value: about })}</span>}
        {found?.exact && <span className="inline-flex items-center gap-1 font-medium text-include"><Check className="size-3.5" aria-hidden />{t("quoteFound")}</span>}
        {found && !found.exact && <span className="font-medium text-maybe-ink">{t("quoteNear")}</span>}
        {found === null && <span className="font-medium text-maybe-ink">{t("quoteMissing")}</span>}
        {found && <Button type="button" size="xs" variant="outline" className="h-auto min-h-7 whitespace-normal py-1 text-left" onClick={onShow} aria-label={`${t(found.exact ? "showQuote" : "showNear")} (${label})`}><TextSearch aria-hidden />{t(found.exact ? "showQuote" : "showNear")}</Button>}
      </div>
    </div>
  );
}

/** One question of the form: its label, its answer, what is wrong with it, the answer it takes the
 *  place of (the verified one while it is corrected, else the one of the AI), and the quote that
 *  proves it. `auto` takes the place of the control for what Krinea fills in itself. */
export function FieldRow({ f, value, onChange, check, quote, found, proposed, verified, onShow, readOnly, auto }: {
  f: Field; value: string; onChange: (v: string) => void; check?: ExtractionCheck; quote: string; found: Found | null | undefined;
  proposed: string; verified?: string; onShow: () => void; readOnly: boolean; auto?: ReactNode;
}) {
  const t = useTranslations("review.extraction");
  const display = useDisplay();
  const id = controlId(f.name);
  const differs = !blank(proposed) && looseKey(proposed) !== looseKey(value);
  const described = [f.hint ? `${id}-hint` : "", check ? `${id}-check` : ""].filter(Boolean).join(" ") || undefined;
  const aria: Aria = { id, "aria-describedby": described, ...(check?.severity === "error" ? { "aria-invalid": true as const } : {}) };
  const name = <>{f.label}{f.required && <><span aria-hidden className="text-exclude"> *</span><span className="sr-only"> ({t("required")})</span></>}</>;
  // Only a control that takes a label has one that points to it.
  const tied = !auto && !readOnly && f.kind !== "multi";
  return (
    <div id={`${id}-row`} className="space-y-2">
      {tied ? <Label id={`${id}-label`} htmlFor={id} className="leading-snug">{name}</Label> : <p id={`${id}-label`} className="text-sm font-medium leading-snug">{name}</p>}
      {f.hint && <p id={`${id}-hint`} className="max-w-prose text-xs leading-relaxed text-muted-foreground">{f.hint}</p>}
      {auto ?? (readOnly
        ? <p className={cn("whitespace-pre-wrap break-words text-sm", blank(value) && "text-muted-foreground")}>{blank(value) ? t("noAnswer") : display(f, value)}</p>
        : <Control f={f} value={value} onChange={onChange} aria={aria} />)}
      {check && (
        <p id={`${id}-check`} className={cn("text-sm font-medium", check.severity === "error" ? "text-exclude" : "text-maybe-ink")}>
          {t(`checks.${check.code}` as "checks.required", { value: check.value ?? "", options: check.options ?? "" })}
        </p>
      )}
      {verified !== undefined && !auto ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="min-w-0 break-words">{blank(verified) ? t("verifiedEmpty") : t("verifiedWas", { value: display(f, verified) })}</span>
          {!readOnly && <Button type="button" size="xs" variant="ghost" className="text-primary" onClick={() => onChange(verified)} aria-label={t("putBackOf", { field: f.label })}><Undo2 aria-hidden />{t("putBack")}</Button>}
        </p>
      ) : differs && !auto && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          <span className="min-w-0 break-words">{t("aiProposed", { value: display(f, proposed) })}</span>
          {!readOnly && <Button type="button" size="xs" variant="ghost" className="text-primary" onClick={() => onChange(proposed)} aria-label={t("takeBackOf", { value: display(f, proposed), field: f.label })}><Undo2 aria-hidden />{t("takeBack")}</Button>}
        </p>
      )}
      {quote && !auto && <QuoteBlock label={f.label} quote={quote} found={found} about={differs ? display(f, proposed) : undefined} onShow={onShow} />}
      {!readOnly && auto === undefined && !quote && !blank(value) && looseKey(proposed) === looseKey(value) && !check && <p className="text-xs text-muted-foreground">{t("quoteNone")}</p>}
    </div>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-md border border-dashed border-input px-3 py-2 text-sm text-muted-foreground">{children}</p>;

/** The search a study was found by (D-49): Krinea fills it in, there is nothing to type. */
export function SearchValue({ name }: { name: string }) {
  const t = useTranslations("review.extraction");
  return <Empty>{name || t("noAnswer")}</Empty>;
}

/** The link of the DOI of the study's citation (D-52) or, without a DOI, the link the citation holds
 *  (D-60). A reviewer can type a DOI, a handle or a link, which goes into the citation in place of
 *  what the field showed. What is typed is held by the form, which asks before it is lost. */
export function DoiValue({ field, doi, url, typed, onType, onSave, pending, readOnly }: {
  field: string; doi: string; url: string; typed: string | null; onType: (v: string | null) => void; onSave: () => void; pending: boolean; readOnly: boolean;
}) {
  const t = useTranslations("review.extraction");
  const c = useTranslations("common");
  const [focus, setFocus] = useState(false);
  const id = controlId(field);
  const link = doi ? `https://doi.org/${doi}` : webLink(url);
  const editing = typed !== null;
  const box = !readOnly && (editing || !link) && (
    <div className="flex flex-wrap gap-2">
      <Input id={id} className="min-w-40 flex-1" value={typed ?? ""} onChange={(e) => onType(e.target.value)} autoFocus={focus} onFocus={(e) => e.currentTarget.select()}
             onKeyDown={(e) => { if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); onSave(); } }}
             placeholder={t("doiPlaceholder")} aria-label={t("doiPlaceholder")} />
      <Button variant="outline" onClick={onSave} disabled={blank(typed ?? "") || pending}>{t("doiSave")}</Button>
      {editing && <Button variant="ghost" onClick={() => onType(null)}>{c("cancel")}</Button>}
    </div>
  );
  if (!link) return box ? <div className="space-y-1.5">{box}<p className="text-xs leading-relaxed text-muted-foreground">{t("doiHint")}</p></div> : <Empty>{t("noDoi")}</Empty>;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1">
        <a className="flex min-w-0 flex-1 items-center gap-1.5 break-all rounded-md border border-dashed border-input px-3 py-2 text-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={link} target="_blank" rel="noreferrer">
          {link}<ExternalLink className="size-3 shrink-0" aria-hidden /><span className="sr-only"> ({t("newTab")})</span>
        </a>
        {!readOnly && !editing && <Button variant="ghost" size="icon" className="shrink-0" title={t("doiChange")} aria-label={t("doiChange")} onClick={() => { setFocus(true); onType(doi || link); }}><Pencil aria-hidden /></Button>}
      </div>
      {!doi && <p className="text-xs text-muted-foreground">{t("linkNotDoi")}</p>}
      {box}
    </div>
  );
}
