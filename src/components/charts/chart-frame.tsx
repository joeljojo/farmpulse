import type { ReactNode } from "react";
import { strings } from "@/lib/strings";

export type TableColumn = { key: string; label: string; numeric?: boolean };
export type TableRow = Record<string, string | number>;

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
      <details className="text-sm">
        <summary className="cursor-pointer rounded-sm font-medium text-link focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          {strings.chart.tableView}
        </summary>
        <table className="mt-2 w-full border-collapse text-left num">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr className="border-b">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={c.numeric ? "py-1 pr-2 text-right" : "py-1 pr-2"}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b last:border-0">
                {columns.map((c) => (
                  <td key={c.key} className={c.numeric ? "py-1 pr-2 text-right" : "py-1 pr-2"}>
                    {row[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
