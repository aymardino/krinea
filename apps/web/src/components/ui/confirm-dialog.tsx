"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";

export type Confirm = {
  /** The question, with the name of what it is about: "Delete scopus.ris?". */
  title: string;
  /** What will be lost, in numbers, or what will happen. */
  description: React.ReactNode;
  /** The action, as a verb and its object: "Delete 214 references". */
  action: string;
  /** What keeps things as they are; "Cancel" by default. It has the focus when the dialog opens. */
  cancel?: string;
  /** Red, for what cannot be undone. */
  destructive?: boolean;
  /** A word to type before the action is possible, for a loss that nothing brings back. */
  type?: { label: string; value: string };
  onConfirm: () => void | Promise<unknown>;
};

/** Asks before an action that loses something: `const ask = useConfirm(); ask.open({ … }); {ask.dialog}`.
 *  In place of the browser's own box, which cannot say in numbers what goes. */
export function useConfirm() {
  const t = useTranslations("common");
  const [q, setQ] = React.useState<Confirm | null>(null);
  const [typed, setTyped] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  // What had the focus gets it back: the dialog has no trigger of its own.
  const from = React.useRef<HTMLElement | null>(null);
  const open = React.useCallback((question: Confirm) => {
    from.current = document.activeElement as HTMLElement | null;
    setTyped(""); setBusy(false); setQ(question);
  }, []);
  const run = async () => {
    if (!q) return;
    setBusy(true);
    try { await q.onConfirm(); } finally { setBusy(false); setQ(null); }
  };
  const missing = !!q?.type && typed.trim() !== q.type.value;
  const dialog = (
    <Dialog open={!!q} onOpenChange={(o) => { if (!o && !busy) setQ(null); }}>
      {q && (
        <DialogContent role="alertdialog"
                       onOpenAutoFocus={(e) => { if (!q.type) { e.preventDefault(); cancelRef.current?.focus(); } }}
                       onCloseAutoFocus={(e) => { e.preventDefault(); if (from.current?.isConnected) from.current.focus(); }}>
          <DialogHeader>
            <DialogTitle className="break-words">{q.title}</DialogTitle>
            <DialogDescription asChild><div className="text-sm leading-relaxed text-muted-foreground">{q.description}</div></DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!missing && !busy) void run(); }}>
            {q.type && <Field label={q.type.label}>{(p) => <Input {...p} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />}</Field>}
            <DialogFooter>
              <Button ref={cancelRef} type="button" variant="outline" onClick={() => setQ(null)} disabled={busy}>{q.cancel ?? t("cancel")}</Button>
              <Button type="submit" variant={q.destructive ? "destructive" : "default"} disabled={busy || missing}>{q.action}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
  return { open, dialog };
}
