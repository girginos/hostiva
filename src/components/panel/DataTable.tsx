import { useMemo, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { Empty, ErrorBox } from "../common";
import { useUrlState } from "./useUrlState";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: "right";
  hideOnMobile?: boolean;
};

type Props<T> = {
  rows: T[] | null | undefined;
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  rowHref?: (row: T) => string;
  searchText?: (row: T) => string;
  searchPlaceholder?: string;
  filters?: ReactNode;
  activeFilters?: { label: string; clear: () => void }[];
  pageSize?: number;
  loading?: boolean;
  error?: string;
  retry?: () => void;
  empty?: { title: string; text: string; action?: ReactNode };
  toolbar?: ReactNode;
  param?: string;
};

// Satırın tamamı tıklanabilir; arama ve sayfa adreste (?q=&page=) tutulur.
export default function DataTable<T>({ rows, columns, rowKey, rowHref, searchText, searchPlaceholder = "Ara…", filters, activeFilters = [], pageSize = 10, loading, error, retry, empty, toolbar, param = "" }: Props<T>) {
  const [q, setQ] = useUrlState(param + "q");
  const [pageStr, setPage] = useUrlState(param + "page", "1");
  const filtered = useMemo(() => {
    const list = rows || [];
    const s = q.trim().toLocaleLowerCase("tr");
    return s && searchText ? list.filter((r) => searchText(r).toLocaleLowerCase("tr").includes(s)) : list;
  }, [rows, q, searchText]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(Math.max(1, Number(pageStr) || 1), pages);
  const slice = filtered.slice((page - 1) * pageSize, page * pageSize);
  const go = (n: number) => setPage(String(n));
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);

  if (error) return <ErrorBox message={error} retry={retry} />;
  const chips = [...(q ? [{ label: "Arama: " + q, clear: () => setQ("") }] : []), ...activeFilters];

  return (
    <div className="grid gap-3">
      {(searchText || filters || toolbar) && (
        <div className="flex flex-wrap items-center gap-2">
          {searchText && (
            <div className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => { setQ(e.target.value); setPage("1"); }} placeholder={searchPlaceholder} aria-label={searchPlaceholder} className="h-11 pl-9 md:h-9" />
            </div>
          )}
          {filters}
          {toolbar && <div className="ml-auto flex gap-2">{toolbar}</div>}
        </div>
      )}
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {chips.map((c) => <button key={c.label} onClick={() => { c.clear(); setPage("1"); }} className="inline-flex min-h-8 items-center gap-1 rounded-full bg-primary/10 px-3 font-semibold text-primary hover:bg-primary/20">{c.label}<X className="size-3" /></button>)}
          <Button variant="ghost" size="sm" onClick={() => { chips.forEach((c) => c.clear()); setPage("1"); }}>Temizle</Button>
        </div>
      )}
      {loading && !rows ? (
        <div className="grid gap-2 rounded-2xl border bg-card p-4" aria-busy="true">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
      ) : filtered.length === 0 ? (
        <Empty title={q || chips.length ? "Sonuç bulunamadı" : empty?.title || "Kayıt yok"} text={q || chips.length ? "Aramayı veya filtreleri değiştirmeyi deneyin." : empty?.text || "Burada gösterilecek kayıt yok."} action={q || chips.length ? <Button variant="outline" onClick={() => { chips.forEach((c) => c.clear()); setPage("1"); }}>Filtreleri temizle</Button> : empty?.action} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((c) => <TableHead key={c.key} className={(c.align === "right" ? "text-right " : "") + (c.hideOnMobile ? "hidden md:table-cell " : "") + (c.className || "")}>{c.header}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {slice.map((r) => {
                const href = rowHref?.(r);
                return (
                  <TableRow
                    key={rowKey(r)}
                    tabIndex={href ? 0 : undefined}
                    onClick={href ? () => { window.location.hash = href; } : undefined}
                    onKeyDown={href ? (e) => { if (e.key === "Enter" && e.target === e.currentTarget) window.location.hash = href; } : undefined}
                    className={href ? "cursor-pointer hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none" : ""}
                  >
                    {columns.map((c) => <TableCell key={c.key} className={(c.align === "right" ? "text-right " : "") + (c.hideOnMobile ? "hidden md:table-cell " : "") + (c.className || "")}>{c.cell(r)}</TableCell>)}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {filtered.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          <span>{filtered.length} kayıttan {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, filtered.length)} arası</span>
          <Pagination className="mx-0 w-auto">
            <PaginationContent>
              <PaginationItem><PaginationPrevious href="#" onClick={(e) => { e.preventDefault(); if (page > 1) go(page - 1); }} aria-disabled={page === 1} /></PaginationItem>
              {nums.map((n, i) => (
                <PaginationItem key={n}>
                  {i > 0 && n - nums[i - 1] > 1 && <span className="px-1">…</span>}
                  <PaginationLink href="#" isActive={n === page} onClick={(e) => { e.preventDefault(); go(n); }}>{n}</PaginationLink>
                </PaginationItem>
              ))}
              <PaginationItem><PaginationNext href="#" onClick={(e) => { e.preventDefault(); if (page < pages) go(page + 1); }} aria-disabled={page === pages} /></PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>
      )}
    </div>
  );
}
