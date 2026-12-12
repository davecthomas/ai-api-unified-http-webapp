import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

/** A control with its label, an optional mark, and a hint: every form field's frame. */
export function LabeledField({
  id,
  label,
  optional,
  hint,
  children,
}: {
  id: string;
  label: ReactNode;
  optional?: boolean;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline gap-2">
        <Label htmlFor={id} className="font-mono text-[12.5px]">
          {label}
        </Label>
        {optional && <span className="text-[10.5px] tracking-wide text-muted-foreground uppercase">optional</span>}
      </div>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
