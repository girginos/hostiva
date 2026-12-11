import type { ReactNode } from "react";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { ADMIN_BASE } from "./panel/adminNav";
import { ErrorBox } from "./common";

export const linkCls = "font-semibold text-primary hover:underline";

export function Crumbs({ list, listHref, current }: { list: string; listHref: string; current: string }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem><BreadcrumbLink href={"#" + ADMIN_BASE + "/" + listHref}>{list}</BreadcrumbLink></BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem><BreadcrumbPage>{current}</BreadcrumbPage></BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

export function RecordState({ loading, error, data, retry, what, listHref, listLabel }: { loading: boolean; error: string; data: unknown; retry: () => void; what: string; listHref: string; listLabel: string }) {
  if (loading && !data) return <div className="grid gap-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-24 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (error && !data) {
    if (/bulunamad/i.test(error)) return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
        <SearchX className="size-10 text-muted-foreground" />
        <h2 className="text-xl font-extrabold">{what} bulunamadı</h2>
        <p className="text-sm text-muted-foreground">Bu numaraya ait bir kayıt yok ya da silinmiş olabilir.</p>
        <a href={"#" + ADMIN_BASE + "/" + listHref}><Button variant="outline">{listLabel} listesine dön</Button></a>
      </div>
    );
    return <ErrorBox message={error} retry={retry} />;
  }
  return null;
}

export function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y rounded-2xl border bg-card px-5">
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5 text-sm sm:grid-cols-[11rem_1fr]">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0 break-words font-semibold">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Event({ title, text, at, tone = "bg-primary" }: { title: string; text?: string; at?: string; tone?: string }) {
  return (
    <li className="relative pb-5 pl-6 last:pb-0">
      <span className={"absolute left-0 top-1.5 size-3 rounded-full " + tone} aria-hidden />
      <span className="absolute bottom-0 left-[5px] top-4 w-px bg-border" aria-hidden />
      <p className="text-sm font-bold">{title}{at && <span className="ml-2 text-xs font-normal text-muted-foreground">{at}</span>}</p>
      {text && <p className="text-sm text-muted-foreground">{text}</p>}
    </li>
  );
}
