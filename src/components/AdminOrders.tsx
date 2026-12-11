import { useUrlState } from "./panel/useUrlState";
import { fmtDate, money } from "./api";
import { useLoad } from "./common";
import { Opt, type P } from "./AdminShared";
import DataTable from "./panel/DataTable";
import { adminLink } from "./panel/adminLinks";
import { linkCls } from "./AdminRecord";

export const STAGES: Record<string, [string, string]> = {
  beklemede: ["Beklemede", "bg-slate-500/15 text-slate-700 dark:text-slate-300"],
  odeme_bekleniyor: ["Ödeme bekleniyor", "bg-amber-500/15 text-amber-700 dark:text-amber-300"],
  kuruluyor: ["Kuruluyor", "bg-sky-500/15 text-sky-700 dark:text-sky-300"],
  aktif: ["Aktif", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"],
  iptal: ["İptal", "bg-rose-500/15 text-rose-700 dark:text-rose-300"],
  iade: ["İade", "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300"],
};

export function Stage({ s }: { s: string }) {
  const [l, c] = STAGES[s] || [s, "bg-muted"];
  return <span className={"inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold " + c}>{l}</span>;
}

export default function AdminOrders({ onExpired }: P) {
  const [status, setStatus] = useUrlState("status", "all");
  const [product, setProduct] = useUrlState("product", "all");
  const { data, error, loading, reload } = useLoad<any>("admin-orders?all=1", onExpired);
  const rows = (data?.orders || []).filter((o: any) => (status === "all" || o.stage === status) && (product === "all" || (data.products || []).find((p: any) => String(p.id) === product)?.name === o.product));
  const prodName = (data?.products || []).find((p: any) => String(p.id) === product)?.name || product;

  return (
    <DataTable
      rows={data ? rows : null}
      loading={loading}
      error={error}
      retry={reload}
      rowKey={(o: any) => o.id}
      rowHref={(o: any) => adminLink.order(o.id)}
      searchText={(o: any) => "#" + o.id + " " + (o.customer || "") + " " + (o.domain || "") + " " + (o.tracking_code || "") + " " + (o.invoice_number || "")}
      searchPlaceholder="Müşteri, alan adı veya takip kodu ara"
      filters={<>
        <div className="w-48"><Opt value={status} onChange={setStatus} items={[["all", "Tüm durumlar"], ...Object.entries(STAGES).map(([k, v]) => [k, v[0]] as [string, string])]} /></div>
        <div className="w-48"><Opt value={product} onChange={setProduct} items={[["all", "Tüm paketler"], ...(data?.products || []).map((p: any) => [String(p.id), p.name] as [string, string])]} /></div>
      </>}
      activeFilters={[
        ...(status !== "all" ? [{ label: "Durum: " + (STAGES[status]?.[0] || status), clear: () => setStatus("all") }] : []),
        ...(product !== "all" ? [{ label: "Paket: " + prodName, clear: () => setProduct("all") }] : []),
      ]}
      empty={{ title: "Henüz sipariş yok", text: "Müşteriler Paketler sayfasından sipariş verdiğinde burada listelenir." }}
      columns={[
        { key: "n", header: "No", cell: (o: any) => <a href={adminLink.order(o.id)} className={linkCls}>#{o.id}</a> },
        { key: "c", header: "Müşteri", cell: (o: any) => (
          <span className="block min-w-0"><a href={adminLink.customer(o.user_id)} onClick={(e) => e.stopPropagation()} className="block truncate font-semibold hover:text-primary hover:underline">{o.customer || "—"}</a><span className="block truncate text-xs text-muted-foreground">{o.domain}</span></span>) },
        { key: "p", header: "Paket", hideOnMobile: true, cell: (o: any) => o.product || "—" },
        { key: "f", header: "Fatura", hideOnMobile: true, cell: (o: any) => o.invoice_id ? <a href={adminLink.invoice(o.invoice_id)} onClick={(e) => e.stopPropagation()} className={linkCls}>{o.invoice_number || "#" + o.invoice_id}</a> : "—" },
        { key: "t", header: "Toplam", align: "right", cell: (o: any) => <span className="font-bold">{money(o.total)}</span> },
        { key: "s", header: "Durum", cell: (o: any) => <Stage s={o.stage} /> },
        { key: "d", header: "Tarih", hideOnMobile: true, cell: (o: any) => <span className="text-muted-foreground">{fmtDate(o.created_at)}</span> },
      ]}
    />
  );
}
