import { useState, type Key, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/atoms/button";
import { Spinner } from "@/components/atoms/spinner";

type SortValue = string | number | null | undefined;
type Sort = { column: string; direction: "ascending" | "descending" };

export type DataTableColumn<Row> = {
  id: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  sortValue?: (row: Row) => SortValue;
};

type DataTableProps<Row> = {
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  getRowKey: (row: Row) => Key;
  caption?: string;
  loading?: boolean;
  emptyMessage?: ReactNode;
  pageSize?: number;
  sorting?: {
    columns: readonly string[];
    sort: Sort;
    onSortChange: (sort: Sort) => void;
  };
  pagination?: {
    page: number;
    totalPages: number;
    onPageChange: (page: number) => void;
  };
};

const compareValues = (
  left: SortValue,
  right: SortValue,
  collator: Intl.Collator,
  sort: Sort,
) => {
  if (left == null) return right == null ? 0 : 1;
  if (right == null) return -1;
  const order =
    typeof left === "number" && typeof right === "number"
      ? left - right
      : collator.compare(String(left), String(right));
  return sort.direction === "ascending" ? order : -order;
};

export const DataTable = <Row,>({
  columns,
  rows,
  getRowKey,
  caption,
  loading = false,
  emptyMessage,
  pageSize = 10,
  sorting,
  pagination,
}: DataTableProps<Row>) => {
  const { t, i18n } = useTranslation("common");
  const [sort, setSort] = useState<Sort | null>(null);
  const [page, setPage] = useState(1);
  const size = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 10;
  const pageCount = Math.max(
    1,
    pagination?.totalPages ?? Math.ceil(rows.length / size),
  );
  const currentPage = Math.min(pagination?.page ?? page, pageCount);
  const start = (currentPage - 1) * size;
  const activeSort = sorting?.sort ?? sort;
  const sortValue = columns.find(({ id }) => id === sort?.column)?.sortValue;
  let orderedRows = rows;

  if (!sorting && sort && sortValue) {
    const collator = new Intl.Collator(i18n.resolvedLanguage, {
      numeric: true,
      sensitivity: "base",
    });
    orderedRows = [...rows].sort((left, right) =>
      compareValues(sortValue(left), sortValue(right), collator, sort),
    );
  }
  const pageRows = pagination
    ? orderedRows
    : orderedRows.slice(start, start + size);
  const changePage = pagination?.onPageChange ?? setPage;

  const sortBy = (column: string) => {
    const next: Sort = {
      column,
      direction:
        activeSort?.column === column && activeSort.direction === "ascending"
          ? "descending"
          : "ascending",
    };
    if (sorting) {
      sorting.onSortChange(next);
      return;
    }
    setSort(next);
    changePage(1);
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table
          className="w-full border-collapse text-left text-sm"
          aria-busy={loading}
        >
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-slate-50 text-slate-700">
            <tr>
              {columns.map(({ id, header, sortValue }) => {
                const sortable = sorting
                  ? sorting.columns.includes(id)
                  : Boolean(sortValue);
                const direction =
                  sortable && activeSort?.column === id
                    ? activeSort.direction
                    : undefined;
                return (
                  <th
                    key={id}
                    scope="col"
                    aria-sort={direction}
                    className="px-4 py-3 font-semibold"
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => sortBy(id)}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-sm text-left hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700"
                      >
                        {header}
                        <span
                          aria-hidden="true"
                          className={
                            direction ? "text-blue-800" : "text-slate-500"
                          }
                        >
                          {direction === "ascending"
                            ? "↑"
                            : direction === "descending"
                              ? "↓"
                              : "↕"}
                        </span>
                      </button>
                    ) : (
                      header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 border-t border-slate-200 text-slate-950">
            {loading || rows.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(1, columns.length)}
                  className="px-4 py-8 text-center text-slate-600"
                >
                  {loading ? (
                    <span
                      role="status"
                      className="inline-flex items-center gap-2"
                    >
                      <Spinner />
                      {t("table.loading")}
                    </span>
                  ) : (
                    (emptyMessage ?? t("table.empty"))
                  )}
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr key={getRowKey(row)}>
                  {columns.map(({ id, cell }) => (
                    <td key={id} className="px-4 py-3">
                      {cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {!loading && pageCount > 1 && (
        <nav
          aria-label={t("table.pagination")}
          className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 px-4 py-3"
        >
          <Button
            variant="secondary"
            size="sm"
            disabled={currentPage === 1}
            onClick={() => changePage(currentPage - 1)}
          >
            {t("table.previous")}
          </Button>
          <span aria-live="polite" className="text-sm text-slate-600">
            {t("table.page", { page: currentPage, total: pageCount })}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={currentPage === pageCount}
            onClick={() => changePage(currentPage + 1)}
          >
            {t("table.next")}
          </Button>
        </nav>
      )}
    </div>
  );
};
