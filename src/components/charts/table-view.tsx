import { strings } from "@/lib/strings";

export type TableColumn = { key: string; label: string; numeric?: boolean };
export type TableRow = Record<string, string | number>;

/** Every chart's table view (spec 1.7): the same numbers as text, closed by default, keyboard-reachable. */
export function TableView({ title, columns, rows }: { title: string; columns: TableColumn[]; rows: TableRow[] }) {
  return (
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
  );
}
