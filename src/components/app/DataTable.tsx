import type { ReactNode } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface Column<T> {
  label: string;
  value: (row: T, index: number) => ReactNode;
  numeric?: boolean;
  className?: string;
}

/** A compact table for numbers and lists; numbers align right in tabular figures. */
export function DataTable<T>({ columns, rows, empty = "Nothing to show." }: { columns: Column<T>[]; rows: T[]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table className="text-[13px]">
        <TableHeader className="bg-muted/40">
          <TableRow>
            {columns.map((c) => (
              <TableHead key={c.label} className={cn("h-8 text-xs font-medium", c.numeric && "text-right", c.className)}>
                {c.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, i) => (
            <TableRow key={i}>
              {columns.map((c) => (
                <TableCell key={c.label} className={cn("py-1.5", c.numeric && "text-right font-mono tabular", c.className)}>
                  {c.value(row, i)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
