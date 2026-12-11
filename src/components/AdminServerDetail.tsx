import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLoad, PanelBadge, StatusBadge } from "./common";
import { call, type P } from "./AdminShared";
import { Crumbs, RecordState, Rows } from "./AdminRecord";
import { Capacity } from "./AdminServers";
import ServerForm from "./ServerForm";
import DataTable from "./panel/DataTable";
import ConfirmDialog from "./panel/ConfirmDialog";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";
import { ADMIN_BASE } from "./panel/adminNav";
import { fmtDate, money } from "./api";

const TABS = ["genel", "hizmetler", "ayarlar"];
const link = "font-semibold text-primary hover:underline";

export function AdminServerDetail({ id, onExpired }: P & { id: string }) {
  const sv = useLoad<any>("servers", onExpired);
  const svc = useLoad<any>("admin-services", onExpired);
  const pl = useLoad<any>("panels", onExpired);
  const [tabQ, setTab] = useUrlState("tab", "genel");
  const tab = TABS.includes(tabQ) ? tabQ : "genel";
  const [edit, setEdit] = useState<any>(null);
  const [del, setDel] = useState(false);
  const s = (sv.data?.servers || []).find((x: any) => String(x.id) === id);
  const notFound = !!sv.data && !s;
  const st = RecordState({ loading: sv.loading, error: notFound ? "bulunamadı" : sv.error, data: s, retry: sv.reload, what: "Sunucu", listHref: "sunucular", listLabel: "Sunucu" });
  if (st) return st;
  if (!s) return null;
  const list = (svc.data?.services || []).filter((x: any) => String(x.server_id) === id);
  const conn = (pl.data?.panels || []).find((p: any) => p.id === s.panel_id);
  const doDel = async () => {
    setDel(false);
    if (await call(onExpired, "servers?id=" + s.id, "DELETE", undefined, "Sunucu kaydı silindi.")) window.location.hash = "#" + ADMIN_BASE + "/sunucular";
  };

  return (
    <div className="grid gap-5">
      <Crumbs list="Sunucular" listHref="sunucular" current={s.name} />
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">{s.name}</h2><PanelBadge panel={s.panel} /><span className={"text-xs font-bold " + (s.active ? "text-emerald-600 dark:text-emerald-300" : "text-muted-foreground")}>{s.active ? "● Yeni hesaba açık" : "○ Kapalı"}</span></div>
          <p className="text-sm text-muted-foreground">Sunucu no #{s.id} · {s.hostname}{s.ip ? " · " + s.ip : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2"><Button onClick={() => setEdit(s)}><Pencil className="size-4" /> Düzenle</Button><Button variant="outline" onClick={() => setDel(true)}><Trash2 className="size-4 text-rose-500" /> Sil</Button></div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="genel" className="min-h-9">Genel bakış</TabsTrigger>
          <TabsTrigger value="hizmetler" className="min-h-9">Hizmetler ({list.length})</TabsTrigger>
          <TabsTrigger value="ayarlar" className="min-h-9">Ağ ve ayarlar</TabsTrigger>
        </TabsList>
        <TabsContent value="genel" className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border bg-card p-5"><p className="mb-3 font-bold">Kapasite</p><Capacity s={s} /><p className="mt-3 text-sm text-muted-foreground">Beklemede, aktif ve askıdaki hizmetler dolu sayılır. Boş kapasite: {Math.max(0, Number(s.max_accounts) - Number(s.accounts))} hesap.</p></div>
          <Rows rows={[["Panel", s.panel], ["Panel bağlantısı", conn ? conn.name : s.panel_id ? "#" + s.panel_id : "Atanmadı"], ["Sunucu adresi", s.hostname], ["IP", s.ip], ["Oluşturulma", fmtDate(s.created_at)]]} />
        </TabsContent>
        <TabsContent value="hizmetler" className="mt-4">
          <DataTable
            param="h"
            rows={svc.data ? list : null}
            loading={svc.loading}
            error={svc.error}
            retry={svc.reload}
            rowKey={(x: any) => x.id}
            rowHref={(x: any) => adminLink.service(x.id)}
            searchText={(x: any) => x.domain + " " + x.client_name}
            searchPlaceholder="Alan adı veya müşteri ara"
            empty={{ title: "Bu sunucuda hizmet yok", text: "Sipariş onaylandığında ya da hesap açılırken bu sunucu seçildiğinde hizmetler burada listelenir." }}
            columns={[
              { key: "d", header: "Alan adı", cell: (x: any) => <a href={adminLink.service(x.id)} className={link}>{x.domain}</a> },
              { key: "c", header: "Müşteri", cell: (x: any) => <a href={adminLink.customer(x.user_id)} onClick={(e) => e.stopPropagation()} className="font-medium hover:text-primary hover:underline">{x.client_name}</a> },
              { key: "p", header: "Paket", hideOnMobile: true, cell: (x: any) => x.product_name },
              { key: "a", header: "Tutar", align: "right", hideOnMobile: true, cell: (x: any) => money(x.recurring ?? x.amount) },
              { key: "s", header: "Durum", cell: (x: any) => <StatusBadge status={x.status} /> },
            ]}
          />
        </TabsContent>
        <TabsContent value="ayarlar" className="mt-4 grid gap-4">
          <Rows rows={[["NS1", s.ns1], ["NS2", s.ns2], ["Posta sunucusu (MX)", s.mail_host], ["Panel giriş adresi", s.login_url]]} />
          <div><Button variant="outline" onClick={() => setEdit(s)}><Pencil className="size-4" /> Ayarları düzenle</Button></div>
        </TabsContent>
      </Tabs>

      <ServerForm edit={edit} onClose={() => setEdit(null)} onSaved={sv.reload} onExpired={onExpired} />
      <ConfirmDialog open={del} title={s.name + " kaydı silinsin mi?"} text="Sunucu kaydı silinir; panelde herhangi bir değişiklik yapılmaz. Hesapları olan sunucunun silinmesi reddedilebilir." onConfirm={doDel} onCancel={() => setDel(false)} />
    </div>
  );
}
