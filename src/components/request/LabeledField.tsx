import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * A control with its label, an optional mark, and a hint: every form field's
 * frame. The label is what a person calls the field; the API name it is sent
 * as sits beside it, small, for anyone reading the request.
 */
export function LabeledField({
  id,
  label,
  apiName,
  optional,
  hint,
  muted,
  children,
}: {
  id: string;
  label: ReactNode;
  apiName?: string;
  optional?: boolean;
  hint?: ReactNode;
  muted?: boolean;
  children: ReactNode;
}) {
  const showApi = apiName && typeof label === "string" && label.toLowerCase() !== apiName.replaceAll("_", " ");
  return (
    <div className="space-y-1.5">
      {/* The label keeps its line; the API name gives way first, then truncates. */}
      <div className="flex min-w-0 items-baseline gap-2">
        <Label htmlFor={id} className={cn("shrink-0 text-[13px] whitespace-nowrap", muted && "text-muted-foreground")}>
          {label}
        </Label>
        {showApi && (
          <code title={apiName} className="min-w-0 truncate text-[11px] text-muted-foreground">
            {apiName}
          </code>
        )}
        {optional && <span className="ml-auto shrink-0 text-[10.5px] tracking-wide text-muted-foreground uppercase">optional</span>}
      </div>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
