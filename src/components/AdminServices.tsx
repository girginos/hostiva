import { useLoad, StatusBadge, PanelBadge } from "./common";
import { fmtDate, money } from "./api";
import { Opt, type P } from "./AdminShared";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";

const STATUSES: [string, string][] = [["all", "Tüm durumlar"], ["beklemede", "Beklemede"], ["aktif", "Aktif"], ["askida", "Askıda"], ["feshedildi", "Feshedildi"]];
const link = "font-semibold text-primary hover:underline";

export function AdminServices({ onExpired }: P) {
  const [status, setStatus] = useUrlState("status", "all");
  const { data, error, loading, reload } = useLoad<any>("admin-services", onExpired);
  const rows = (data?.services || []).filter((s: any) => status === "all" || s.status === status);
  const stLabel = STATUSES.find((x) => x[0] === status)?.[1] || status;

  return (
    <DataTable
      rows={data ? rows : null}
      loading={loading}
      error={error}
      retry={reload}
      rowKey={(s: any) => s.id}
      rowHref={(s: any) => adminLink.service(s.id)}
      searchText={(s: any) => s.domain + " " + s.client_name + " " + (s.product_name || "") + " " + (s.username || "")}
      searchPlaceholder="Alan adı, müşteri veya paket ara"
      filters={<div className="w-44"><Opt value={status} onChange={setStatus} items={STATUSES} /></div>}
      activeFilters={status !== "all" ? [{ label: "Durum: " + stLabel, clear: () => setStatus("all") }] : []}
      empty={{ title: "Hizmet yok", text: "Sipariş onaylandığında hizmetler burada listelenir." }}
      columns={[
        { key: "d", header: "Alan adı", cell: (s: any) => (
          <span className="flex flex-wrap items-center gap-2"><a href={adminLink.service(s.id)} className={link}>{s.domain}</a>
            {s.cancellation && <span className={"rounded-full px-2 py-0.5 text-[11px] font-bold " + (s.cancellation.status === "bekliyor" ? "bg-amber-500/20 text-amber-700 dark:text-amber-300" : "bg-rose-500/20 text-rose-700 dark:text-rose-300")}>{s.cancellation.status === "bekliyor" ? "İptal talebi" : s.cancellation.status === "fesih_bekliyor" ? "Fesih zamanı geldi" : "Dönem sonu iptal"}</span>}
          </span>) },
        { key: "c", header: "Müşteri", cell: (s: any) => <a href={adminLink.customer(s.user_id)} onClick={(e) => e.stopPropagation()} className="font-medium hover:text-primary hover:underline">{s.client_name}</a> },
        { key: "p", header: "Paket", hideOnMobile: true, cell: (s: any) => <span className="flex flex-wrap items-center gap-2">{s.product_name}<PanelBadge panel={s.panel} /></span> },
        { key: "v", header: "Vade", hideOnMobile: true, cell: (s: any) => fmtDate(s.next_due) },
        { key: "a", header: "Tutar", align: "right", hideOnMobile: true, cell: (s: any) => <span title={(s.addons || []).length ? "Paket " + money(s.amount) + " + eklentiler" : undefined}>{money(s.recurring ?? s.amount)}</span> },
        { key: "s", header: "Durum", cell: (s: any) => <StatusBadge status={s.status} /> },
      ]}
    />
  );
}
