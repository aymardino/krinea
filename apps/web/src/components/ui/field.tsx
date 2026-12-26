"use client";
import * as React from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type ControlProps = { id: string; "aria-describedby"?: string; "aria-invalid"?: true };

/** A field of a form: its label, its control, a hint and what is wrong with it, tied together for
 *  a click on the label and for screen readers. The control is given the ids by a function:
 *  `<Field label="Title">{(p) => <Input {...p} value={v} />}</Field>`. */
export function Field({ label, hint, error, hideLabel, className, children }: {
  label: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; hideLabel?: boolean; className?: string;
  children: (props: ControlProps) => React.ReactNode;
}) {
  const id = React.useId();
  const described = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className={cn(hideLabel && "sr-only")}>{label}</Label>
      {children({ id, "aria-describedby": described, ...(error ? { "aria-invalid": true as const } : {}) })}
      {hint && <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-sm font-medium text-exclude">{error}</p>}
    </div>
  );
}
