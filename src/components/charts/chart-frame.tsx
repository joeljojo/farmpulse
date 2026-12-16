import type { ReactNode } from "react";
import { TableView, type TableColumn, type TableRow } from "@/components/charts/table-view";
import { strings } from "@/lib/strings";

export type { TableColumn, TableRow };

type ChartFrameProps = {
  /** A question or statement (spec 1.7: one message per chart). */
  title: string;
  /** Plain-language answer to the title. */
  caption: string;
  /** Source, period and level, shown next to every figure. */
  source: string;
  columns: TableColumn[];
  rows: TableRow[];
  children: ReactNode;
};

/** Wraps every chart with its title, caption, source and an accessible table view. */
export function ChartFrame({ title, caption, source, columns, rows, children }: ChartFrameProps) {
  return (
    <figure className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div aria-hidden>{children}</div>
      <figcaption className="text-sm">{caption}</figcaption>
      <p className="text-xs text-muted-foreground">
        {strings.chart.source}: {source}
      </p>
      <TableView title={title} columns={columns} rows={rows} />
    </figure>
  );
}
