import { useLocale } from "../lib/i18n";
import type { Cell, Column } from "../services/api";
import { CellText, Empty, TypeLabel } from "./ui";

export function PreviewTable({
  columns,
  rows,
  onColumn,
}: {
  columns: Column[];
  rows: Cell[][];
  onColumn?: (index: number) => void;
}) {
  const { t, count } = useLocale();
  return (
    <div className="table-scroll">
      <table className="preview-table">
        <thead>
          <tr>
            <th scope="col" className="row-number">
              #
            </th>
            {columns.map((column, index) => (
              <th scope="col" key={column.name}>
                {onColumn ? (
                  <button
                    className="plain th-content"
                    onClick={() => onColumn(index)}
                  >
                    <TypeLabel kind={column.kind} />
                    {column.name}
                  </button>
                ) : (
                  <span className="th-content">
                    <TypeLabel kind={column.kind} />
                    {column.name}
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              <th scope="row" className="row-number">
                {count(index + 1)}
              </th>
              {row.map((value, cell) => (
                <td key={cell}>
                  <CellText value={value} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <Empty>{t("This table contains headers only.")}</Empty>}
    </div>
  );
}
