import { useLocale } from "../lib/i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type {
  Column as GridColumn,
  ColumnDef,
  ColumnPinningState,
  SortingState,
  VisibilityState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  Filter,
  PanelRightOpen,
  Pin,
  Search,
} from "lucide-react";
import { usePreferences, useWorkspace } from "../app/store";
import {
  Button,
  CellText,
  Empty,
  ErrorState,
  IconButton,
  Loading,
  Modal,
  PageHeading,
  TypeLabel,
  custom,
} from "../components/ui";
import { asText } from "../lib/format";
import type { Dataset, Models } from "../services/api";
import { api } from "../services/api";
import { copyText, saveCsv } from "../services/desktop";
import { ExplorerFilters } from "./ExplorerFilters";

type Row = Models["Row"];
type FilterRule = Models["ColumnFilter"];
type FocusedCell = { row: number; column: number };
type Notice = (message: string, error?: boolean) => void;
const columnKey = (index: number) => "c" + index;
const columnIndex = (id: string) => Number(id.slice(1));
const emptyRows: Row[] = [];
const checkboxWidth = 65;

function pinStyles(column: GridColumn<Row>) {
  const left = column.getIsPinned() === "left";
  return custom({
    width: column.getSize() + "px",
    ...(left
      ? {
          position: "sticky",
          left: column.getStart("left") + checkboxWidth + "px",
          zIndex: 2,
        }
      : {}),
  });
}

export function Explorer({
  dataset,
  notify,
}: {
  dataset: Dataset;
  notify: Notice;
}) {
  const { t, count, errorMessage, language } = useLocale();
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(100);
  const [search, setSearch] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filters, setFilters] = useState<FilterRule[]>([]);
  const [visibility, setVisibility] = useState<VisibilityState>({});
  const [pinning, setPinning] = useState<ColumnPinningState>({
    left: [],
    right: [],
  });
  const [selected, setSelected] = useState<number[]>([]);
  const [cell, setCell] = useState<FocusedCell>();
  const [actionBusy, setActionBusy] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    cell: FocusedCell;
  }>();
  const inspect = useWorkspace((state) => state.inspect);
  const density = usePreferences((state) => state.preferences.density);
  const scroll = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sort = sorting[0];
  const rows = useQuery({
    queryKey: [dataset.id, "rows", page, pageSize, submitted, sorting, filters],
    queryFn: () =>
      api.rows(dataset.id, {
        offset: page * pageSize,
        limit: pageSize,
        search: submitted,
        sort: sort
          ? (dataset.columns[columnIndex(sort.id)]?.name ?? null)
          : null,
        descending: sort?.desc ?? false,
        filters,
      }),
  });
  const definitions = useMemo<ColumnDef<Row>[]>(
    () =>
      dataset.columns.map((column, index) => ({
        id: columnKey(index),
        header: column.name,
        accessorFn: (row) => row.cells[index],
        size: Math.min(310, Math.max(142, column.name.length * 8 + 50)),
        minSize: 84,
        maxSize: 480,
        cell: (context) => (
          <CellText value={context.row.original.cells[index] ?? null} />
        ),
      })),
    [dataset.columns],
  );
  const table = useReactTable({
    columns: definitions,
    data: rows.data?.rows ?? emptyRows,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => String(row.id),
    manualSorting: true,
    enableMultiSort: false,
    columnResizeMode: "onChange",
    state: { sorting, columnVisibility: visibility, columnPinning: pinning },
    onSortingChange: (change) => {
      setSorting(change);
      setPage(0);
    },
    onColumnVisibilityChange: setVisibility,
    onColumnPinningChange: setPinning,
  });
  const displayed = [
    ...table.getLeftVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
  ];
  const rowModel = table.getRowModel().rows;
  const virtual = useVirtualizer({
    count: rowModel.length,
    getScrollElement: () => scroll.current,
    estimateSize: () => (density === "compact" ? 33 : 41),
    overscan: 9,
    scrollMargin: 43,
  });
  useEffect(() => {
    const handle = setTimeout(() => {
      setSubmitted(search);
      setPage(0);
    }, 240);
    return () => clearTimeout(handle);
  }, [search]);
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
  }, [page, sorting, filters, submitted, pageSize]);
  useEffect(() => {
    virtual.measure();
  }, [density, virtual]);
  useEffect(() => {
    if (!menu) return;
    menuButton.current?.focus();
    const dismiss = () => setMenu(undefined);
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("pointerdown", dismiss);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", escape);
    };
  }, [menu]);
  const total = rows.data?.filtered ?? 0;
  const pageIds = rowModel.map((row) => row.original.id);
  const everySelected =
    pageIds.length > 0 && pageIds.every((id) => selected.includes(id));
  const width =
    checkboxWidth +
    displayed.reduce((sum, column) => sum + column.getSize(), 0);

  function toggle(id: number) {
    setSelected((ids) => {
      if (ids.includes(id)) return ids.filter((value) => value !== id);
      if (ids.length >= 500) return ids;
      return [...ids, id];
    });
  }

  async function perform(callback: () => Promise<void>) {
    setActionBusy(true);
    try {
      await callback();
    } catch (error) {
      notify(errorMessage(error), true);
    } finally {
      setActionBusy(false);
    }
  }
  const copyCell = (target: FocusedCell) =>
    perform(async () => {
      await copyText(
        asText(await api.cell(dataset.id, target.row, target.column)),
      );
      notify(t("Cell copied"));
    });
  const outputRows = (save: boolean) =>
    perform(async () => {
      const columns = displayed.map(
        (column) => dataset.columns[columnIndex(column.id)]?.name ?? "",
      );
      const result = await api.exportRows(dataset.id, {
        ids: selected,
        columns,
      });
      if (save) {
        if (
          await saveCsv(
            dataset.name.replace(/\.[^.]+$/, "") + "-selection.csv",
            result.csv,
            language,
          )
        )
          notify(t("Selected rows exported"));
      } else {
        await copyText(result.csv);
        notify(t("Selected rows copied"));
      }
    });

  return (
    <div className="page explorer-page">
      <PageHeading title={t("Data Explorer")} />
      <section
        className="panel grid-panel"
        aria-label={t("Data Explorer grid")}
      >
        <div className="grid-tools">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label={t("Search rows")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("Search all columns…")}
              maxLength={300}
            />
          </label>
          <Button onClick={() => setFilterOpen(true)}>
            <Filter size={15} />
            {t("Filters")}
            {filters.length > 0 && (
              <span className="filter-count">{filters.length}</span>
            )}
          </Button>
          <Button onClick={() => setVisibilityOpen(true)}>
            <Columns3 size={15} />
            {t("Columns")}
          </Button>
          {cell && (
            <IconButton
              label={t("Copy cell")}
              onClick={() => void copyCell(cell)}
              disabled={actionBusy}
            >
              <Copy size={15} />
            </IconButton>
          )}
          {selected.length > 0 && (
            <div className="grid-selection">
              <span>
                {t("{count} selected", { count: count(selected.length) })}
              </span>
              <IconButton
                label={t("Copy selected rows")}
                onClick={() => void outputRows(false)}
                disabled={actionBusy}
              >
                <Copy size={15} />
              </IconButton>
              <IconButton
                label={t("Export selected rows")}
                onClick={() => void outputRows(true)}
                disabled={actionBusy}
              >
                <Download size={15} />
              </IconButton>
              <Button variant="ghost" onClick={() => setSelected([])}>
                {t("Clear")}
              </Button>
            </div>
          )}
        </div>
        <div className="grid-scroll" ref={scroll}>
          <div
            className="data-grid"
            role="table"
            aria-label={dataset.name}
            aria-rowcount={total + 1}
            aria-colcount={displayed.length + 1}
            style={custom({ "--grid-width": width + "px" })}
          >
            <div className="grid-header grid-line" role="row" aria-rowindex={1}>
              <div className="grid-index" role="columnheader">
                <input
                  type="checkbox"
                  aria-label={t("Select this page")}
                  checked={everySelected}
                  disabled={!pageIds.length}
                  onChange={() =>
                    setSelected((ids) =>
                      everySelected
                        ? ids.filter((id) => !pageIds.includes(id))
                        : Array.from(new Set([...ids, ...pageIds])).slice(
                            0,
                            500,
                          ),
                    )
                  }
                />{" "}
                #
              </div>
              {displayed.map((column) => {
                const index = columnIndex(column.id);
                const meta = dataset.columns[index];
                const header = table
                  .getFlatHeaders()
                  .find((candidate) => candidate.column.id === column.id);
                if (!meta || !header) return null;
                const order = column.getIsSorted();
                return (
                  <div
                    role="columnheader"
                    className="grid-column"
                    key={column.id}
                    style={pinStyles(column)}
                    aria-sort={
                      order === "asc"
                        ? "ascending"
                        : order === "desc"
                          ? "descending"
                          : undefined
                    }
                  >
                    <button
                      className="plain grid-sort"
                      aria-label={t("Sort by {column}", { column: meta.name })}
                      onClick={column.getToggleSortingHandler()}
                    >
                      <TypeLabel kind={meta.kind} />
                      <span title={meta.name}>{meta.name}</span>
                      {order === "asc" ? (
                        <ArrowUp size={13} />
                      ) : order === "desc" ? (
                        <ArrowDown size={13} />
                      ) : null}
                      {filters.some((rule) => rule.column === meta.name) && (
                        <Filter
                          size={12}
                          className="accent"
                          aria-label={t("Filtered column")}
                        />
                      )}
                    </button>
                    <IconButton
                      label={t("Inspect {column}", { column: meta.name })}
                      onClick={() => inspect(index)}
                    >
                      <PanelRightOpen size={14} />
                    </IconButton>
                    <span
                      className="column-resize"
                      onMouseDown={header.getResizeHandler()}
                      onTouchStart={header.getResizeHandler()}
                      onDoubleClick={() => column.resetSize()}
                    />
                  </div>
                );
              })}
            </div>
            {rows.isPending && <Loading label={t("Loading rows")} />}
            {rows.isError && (
              <ErrorState
                message={errorMessage(rows.error)}
                retry={() => void rows.refetch()}
              />
            )}
            {rows.data && !rowModel.length && (
              <Empty>
                {dataset.row_count
                  ? t("No rows match the current filters.")
                  : t("This dataset has no data rows.")}
              </Empty>
            )}
            <div
              className="virtual-rows"
              style={{ height: virtual.getTotalSize() }}
            >
              {virtual.getVirtualItems().map((item) => {
                const row = rowModel[item.index];
                if (!row) return null;
                const id = row.original.id;
                const checked = selected.includes(id);
                const visible = [
                  ...row.getLeftVisibleCells(),
                  ...row.getCenterVisibleCells(),
                ];
                return (
                  <div
                    role="row"
                    aria-rowindex={page * pageSize + item.index + 2}
                    key={row.id}
                    className={
                      "grid-line data-row" + (checked ? " selected-row" : "")
                    }
                    style={{
                      height: item.size,
                      transform: "translateY(" + (item.start - 43) + "px)",
                    }}
                  >
                    <div className="grid-index" role="cell">
                      <input
                        type="checkbox"
                        aria-label={t("Select row {number}", {
                          number: id + 1,
                        })}
                        checked={checked}
                        disabled={!checked && selected.length >= 500}
                        onChange={() => toggle(id)}
                      />
                      <span title={String(id + 1)}>{count(id + 1)}</span>
                    </div>
                    {visible.map((entry) => {
                      const column = columnIndex(entry.column.id);
                      const target = { row: id, column };
                      return (
                        <div
                          role="cell"
                          key={entry.id}
                          style={pinStyles(entry.column)}
                          className="grid-cell"
                        >
                          <button
                            className={
                              "plain cell-button" +
                              (cell?.row === id && cell.column === column
                                ? " selected-cell"
                                : "")
                            }
                            onClick={() => setCell(target)}
                            onKeyDown={(event) => {
                              if (
                                (event.metaKey || event.ctrlKey) &&
                                (event.code === "KeyC" ||
                                  event.key.toLowerCase() === "c")
                              ) {
                                event.preventDefault();
                                void copyCell(target);
                              }
                            }}
                            onContextMenu={(event) => {
                              event.preventDefault();
                              setCell(target);
                              setMenu({
                                x: Math.max(
                                  8,
                                  Math.min(
                                    event.clientX,
                                    window.innerWidth - 185,
                                  ),
                                ),
                                y: Math.max(
                                  8,
                                  Math.min(
                                    event.clientY,
                                    window.innerHeight - 120,
                                  ),
                                ),
                                cell: target,
                              });
                            }}
                          >
                            {flexRender(
                              entry.column.columnDef.cell,
                              entry.getContext(),
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <footer className="grid-footer">
          <span>
            {t("{range} of {count} rows", {
              range: total
                ? count(page * pageSize + 1) +
                  "–" +
                  count(Math.min(total, (page + 1) * pageSize))
                : "0",
              count: count(total),
            })}
            {total !== dataset.row_count &&
              " (" +
                t("{count} total", { count: count(dataset.row_count) }) +
                ")"}
          </span>
          <div>
            <label className="inline-control">
              {t("Rows per page")}
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(0);
                }}
              >
                {[25, 50, 100].map((size) => (
                  <option key={size}>{size}</option>
                ))}
              </select>
            </label>
            <IconButton
              label={t("Previous page")}
              disabled={!page || rows.isPending}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={17} />
            </IconButton>
            <IconButton
              label={t("Next page")}
              disabled={rows.isPending || (page + 1) * pageSize >= total}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={17} />
            </IconButton>
          </div>
        </footer>
      </section>
      {filterOpen && (
        <ExplorerFilters
          dataset={dataset}
          filters={filters}
          close={() => setFilterOpen(false)}
          save={(rules) => {
            setFilters(rules);
            setPage(0);
          }}
        />
      )}
      <Modal
        open={visibilityOpen}
        setOpen={setVisibilityOpen}
        title={t("Manage columns")}
        description={t("Show, hide, or pin columns to the left edge.")}
      >
        <div className="modal-body column-manage">
          {table.getAllLeafColumns().map((column) => {
            const name = dataset.columns[columnIndex(column.id)]?.name;
            return (
              <div key={column.id}>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={column.getIsVisible()}
                    disabled={column.getIsVisible() && displayed.length === 1}
                    onChange={column.getToggleVisibilityHandler()}
                  />
                  {name}
                </label>
                <IconButton
                  label={t(
                    column.getIsPinned() ? "Unpin {column}" : "Pin {column}",
                    { column: name ?? "" },
                  )}
                  aria-pressed={Boolean(column.getIsPinned())}
                  disabled={!column.getIsVisible()}
                  onClick={() =>
                    column.pin(column.getIsPinned() ? false : "left")
                  }
                >
                  <Pin size={15} />
                </IconButton>
              </div>
            );
          })}
        </div>
        <div className="modal-actions">
          <Button
            onClick={() => {
              table.resetColumnVisibility();
              table.resetColumnPinning();
            }}
          >
            {t("Reset Columns")}
          </Button>
          <Button variant="primary" onClick={() => setVisibilityOpen(false)}>
            {t("Done")}
          </Button>
        </div>
      </Modal>
      {menu && (
        <div
          className="context-menu"
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            ref={menuButton}
            onClick={() => {
              void copyCell(menu.cell);
              setMenu(undefined);
            }}
          >
            <Copy size={15} />
            {t("Copy cell")}
          </button>
          <button
            onClick={() => {
              inspect(menu.cell.column);
              setMenu(undefined);
            }}
          >
            <PanelRightOpen size={15} />
            {t("Inspect column")}
          </button>
          <button
            disabled={
              !selected.includes(menu.cell.row) && selected.length >= 500
            }
            onClick={() => {
              toggle(menu.cell.row);
              setMenu(undefined);
            }}
          >
            <TableIcon />
            {selected.includes(menu.cell.row)
              ? t("Deselect row")
              : t("Select row")}
          </button>
        </div>
      )}
    </div>
  );
}

function TableIcon() {
  return <Columns3 size={15} />;
}
