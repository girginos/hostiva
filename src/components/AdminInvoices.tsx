import { useState } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fmtDate, money } from "./api";
import { useLoad, Loading, StatusBadge } from "./common";
import { call, Opt, type P } from "./AdminShared";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";
import { linkCls } from "./AdminRecord";

const STATUSES: [string, string][] = [["all", "Tüm durumlar"], ["bildirildi", "Ödeme bildirildi"], ["odenmedi", "Ödenmedi"], ["odendi", "Ödendi"], ["iptal", "İptal"], ["iade", "İade"]];

export function AdminInvoices({ onExpired }: P) {
  const [status, setStatus] = useUrlState("status", "all");
  const [dlg, setDlg] = useState(false);
  const [svc, setSvc] = useState("");
  const { data, error, loading, reload } = useLoad<any>("admin-invoices", onExpired);
  const services = useLoad<any>(dlg ? "admin-services?status=aktif" : null, onExpired);
  const rows = (data?.invoices || []).filter((i: any) => status === "all" || i.status === status);
  const stLabel = STATUSES.find((x) => x[0] === status)?.[1] || status;
  const create = async () => {
    if (!svc) return;
    if (await call(onExpired, "admin-invoices", "POST", { service_id: Number(svc) }, "Yenileme faturası oluşturuldu.")) { setDlg(false); setSvc(""); reload(); }
  };

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">Banka bilgileri, KDV, vade günleri ve otomatik faturalama <a href="#/manage-7lo5hxi5in/fatura-ayarlari" className="font-semibold text-primary hover:underline">Fatura ayarları</a> sayfasında.</p>
      <DataTable
        rows={data ? rows : null}
        loading={loading}
        error={error}
        retry={reload}
        rowKey={(i: any) => i.id}
        rowHref={(i: any) => adminLink.invoice(i.id)}
        searchText={(i: any) => i.number + " " + i.client_name + " " + (i.domain || "")}
        searchPlaceholder="Fatura no, müşteri veya alan adı ara"
        filters={<div className="w-48"><Opt value={status} onChange={setStatus} items={STATUSES} /></div>}
        activeFilters={status !== "all" ? [{ label: "Durum: " + stLabel, clear: () => setStatus("all") }] : []}
        toolbar={<Button onClick={() => setDlg(true)}><Plus className="size-4" /> Yenileme faturası</Button>}
        empty={{ title: "Fatura yok", text: "Sipariş verildiğinde ya da yenileme faturası oluşturduğunuzda faturalar burada listelenir.", action: <Button onClick={() => setDlg(true)}>Yenileme faturası oluştur</Button> }}
        columns={[
          { key: "n", header: "Fatura no", cell: (i: any) => <div><a href={adminLink.invoice(i.id)} className={linkCls}>{i.number}</a>{i.dropped_addons?.length > 0 && <div className="mt-1 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/30 dark:text-amber-200" title={"Katalogda kapalı: " + i.dropped_addons.join(", ")}><AlertTriangle className="size-3" /> Eklenti yenilemeye girmedi: {i.dropped_addons.join(", ")}</div>}</div> },
          { key: "c", header: "Müşteri", cell: (i: any) => <a href={adminLink.customer(i.user_id)} onClick={(e) => e.stopPropagation()} className="font-medium hover:text-primary hover:underline">{i.client_name}</a> },
          { key: "h", header: "Hizmet", hideOnMobile: true, cell: (i: any) => i.service_id ? <a href={adminLink.service(i.service_id)} onClick={(e) => e.stopPropagation()} className="hover:text-primary hover:underline">{i.domain || "#" + i.service_id}</a> : "—" },
          { key: "v", header: "Vade", hideOnMobile: true, cell: (i: any) => fmtDate(i.due_date) },
          { key: "t", header: "Tutar", align: "right", cell: (i: any) => <span className="font-bold">{money(i.amount)}</span> },
          { key: "s", header: "Durum", cell: (i: any) => <StatusBadge status={i.status} /> },
        ]}
      />
      <Dialog open={dlg} onOpenChange={setDlg}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yenileme faturası oluştur</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Tutar ve vade, seçilen hizmetin kaydından alınır.</p>
          {services.loading ? <Loading /> : (
            <Opt value={svc || "none"} onChange={(v) => setSvc(v === "none" ? "" : v)} items={[["none", "Aktif hizmet seçin"], ...((services.data?.services || []).map((s: any) => [String(s.id), s.domain + " · " + s.client_name]) as [string, string][])]} />
          )}
          <DialogFooter><Button variant="outline" onClick={() => setDlg(false)}>Vazgeç</Button><Button disabled={!svc} onClick={create}>Oluştur</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
