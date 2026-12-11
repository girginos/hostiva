import { fmtDate } from "./api";
import { useLoad, StatusBadge } from "./common";
import { Opt, type P } from "./AdminShared";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";
import { linkCls } from "./AdminRecord";

export const DEPTS: Record<string, string> = { teknik: "Teknik destek", fatura: "Fatura", satis: "Satış" };
export const PRIOS: Record<string, string> = { dusuk: "Düşük", orta: "Orta", yuksek: "Yüksek" };
const STATUSES: [string, string][] = [["all", "Tüm durumlar"], ["acik", "Açık"], ["yanitlandi", "Yanıtlandı"], ["kapali", "Kapalı"]];

export function AdminTickets({ onExpired }: P) {
  const [status, setStatus] = useUrlState("status", "all");
  const [dept, setDept] = useUrlState("dept", "all");
  const { data, error, loading, reload } = useLoad<any>("tickets", onExpired);
  const rows = (data?.tickets || []).filter((t: any) => (status === "all" || t.status === status) && (dept === "all" || t.department === dept));

  return (
    <DataTable
      rows={data ? rows : null}
      loading={loading}
      error={error}
      retry={reload}
      rowKey={(t: any) => t.id}
      rowHref={(t: any) => adminLink.ticket(t.id)}
      searchText={(t: any) => "#" + t.id + " " + t.subject + " " + (t.user_name || "")}
      searchPlaceholder="Konu veya müşteri ara"
      filters={<>
        <div className="w-44"><Opt value={status} onChange={setStatus} items={STATUSES} /></div>
        <div className="w-44"><Opt value={dept} onChange={setDept} items={[["all", "Tüm bölümler"], ...Object.entries(DEPTS)]} /></div>
      </>}
      activeFilters={[
        ...(status !== "all" ? [{ label: "Durum: " + (STATUSES.find((x) => x[0] === status)?.[1] || status), clear: () => setStatus("all") }] : []),
        ...(dept !== "all" ? [{ label: "Bölüm: " + (DEPTS[dept] || dept), clear: () => setDept("all") }] : []),
      ]}
      empty={{ title: "Destek talebi yok", text: "Müşteriler talep açtığında burada listelenir." }}
      columns={[
        { key: "n", header: "No", cell: (t: any) => <a href={adminLink.ticket(t.id)} className={linkCls}>#{t.id}</a> },
        { key: "s", header: "Konu", cell: (t: any) => (
          <span className="block min-w-0"><a href={adminLink.ticket(t.id)} className="font-semibold hover:underline">{t.subject}</a>
            <a href={adminLink.customer(t.user_id)} onClick={(e) => e.stopPropagation()} className="block text-xs text-muted-foreground hover:text-primary hover:underline">{t.user_name}</a></span>) },
        { key: "d", header: "Bölüm", hideOnMobile: true, cell: (t: any) => DEPTS[t.department] || t.department },
        { key: "p", header: "Öncelik", hideOnMobile: true, cell: (t: any) => PRIOS[t.priority] || t.priority },
        { key: "u", header: "Güncelleme", hideOnMobile: true, cell: (t: any) => <span className="text-muted-foreground">{fmtDate(t.updated_at)}</span> },
        { key: "st", header: "Durum", cell: (t: any) => <StatusBadge status={t.status} /> },
      ]}
    />
  );
}
