import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { api, fmtDate, money } from "./api";
import { useLoad, StatusBadge, Empty } from "./common";
import type { P } from "./AdminShared";
import { Crumbs, Event, RecordState, Rows, linkCls } from "./AdminRecord";
import { Stage } from "./AdminOrders";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";

const TABS = ["genel", "zaman", "eklentiler"];
const dt = (v: unknown) => (v ? new Date(String(v)).toLocaleString("tr-TR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

export function AdminOrderDetail({ id, onExpired }: P & { id: string }) {
  const { data: d, error, loading, reload } = useLoad<any>("admin-orders?id=" + encodeURIComponent(id), onExpired);
  const [tabQ, setTab] = useUrlState("tab", "genel");
  const tab = TABS.includes(tabQ) ? tabQ : "genel";
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState<"pay" | "open" | null>(null);

  const st = RecordState({ loading, error, data: d, retry: reload, what: "Sipariş", listHref: "siparisler", listLabel: "Sipariş" });
  if (st) return st;
  if (!d) return null;
  const o = d.order, inv = d.invoice, svc = d.service;
  const canPay = inv && svc && (inv.status === "odenmedi" || inv.status === "bildirildi") && svc.status === "beklemede";
  const canOpen = inv?.status === "odendi" && svc?.status === "beklemede";
  const items: any[] = d.items || [];
  const addons: any[] = d.addons || [];

  const fail = (e: any) => { if (e.status === 401) onExpired(); toast.error(e.message); };
  const run = async () => {
    const a = ask; setAsk(null);
    if (!a) return;
    setBusy(true);
    if (a === "pay") {
      try { await api("admin-invoices?id=" + inv.id, "PUT", { action: "paid" }); toast.success("Ödeme onaylandı."); }
      catch (e: any) { fail(e); setBusy(false); return; }
    }
    try { const r: any = await api("admin-services?id=" + svc.id, "PUT", { action: "create" }); toast.success(r?.message || "Hesap açıldı."); }
    catch (e: any) { toast.error((a === "pay" ? "Ödeme onaylandı ancak hesap açılamadı: " : "") + e.message); }
    setBusy(false); reload();
  };
  const addNote = async () => {
    setBusy(true);
    try { await api("admin-orders?id=" + o.id, "PUT", { action: "note", note }); setNote(""); toast.success("Not eklendi."); reload(); }
    catch (e: any) { fail(e); }
    setBusy(false);
  };

  const paid = inv && (inv.status === "odendi" || inv.status === "iade");
  const events = [
    { t: "Sipariş alındı", d: (d.product?.name || "Paket") + " · " + (o.cycle === "yillik" ? "yıllık" : "aylık") + " · " + money(o.total), at: dt(o.created_at), tone: "bg-primary" },
    inv && { t: "Fatura kesildi", d: inv.number, at: dt(inv.created_at), tone: "bg-primary" },
    inv?.notified_at && { t: "Ödeme bildirildi", d: inv.payment_note || "", at: dt(inv.notified_at), tone: "bg-sky-500" },
    paid && { t: "Ödeme onaylandı", d: money(inv.amount), at: dt(inv.paid_at), tone: "bg-emerald-500" },
    svc && (svc.status === "aktif" || svc.status === "askida") && { t: "Hesap kuruldu", d: svc.domain + (svc.username ? " · " + svc.username : ""), at: "", tone: "bg-emerald-500" },
    d.stage === "iptal" && { t: "Sipariş iptal edildi", d: inv?.cancel_reason || "", at: "", tone: "bg-rose-500" },
    d.stage === "iade" && { t: "Ödeme iade edildi", d: inv?.refund_reason || "", at: dt(inv?.refunded_at), tone: "bg-fuchsia-500" },
  ].filter(Boolean) as { t: string; d: string; at: string; tone: string }[];

  return (
    <div className="grid gap-5">
      <Crumbs list="Siparişler" listHref="siparisler" current={"Sipariş #" + o.id} />
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">Sipariş #{o.id}</h2><Stage s={d.stage} /><code className="rounded bg-muted px-2 py-0.5 text-xs">{o.tracking_code}</code></div>
          <p className="text-sm text-muted-foreground"><a href={adminLink.customer(o.user_id)} className={linkCls}>{d.customer || "Müşteri #" + o.user_id}</a> · {o.domain} · {fmtDate(o.created_at)}</p>
        </div>
        {(canPay || canOpen) && <Button disabled={busy} onClick={() => setAsk(canPay ? "pay" : "open")}>{canPay ? "Ödemeyi onayla ve hesabı aç" : "Hesabı aç"}</Button>}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto"><TabsList>
          <TabsTrigger value="genel">Genel bakış</TabsTrigger>
          <TabsTrigger value="zaman">Zaman çizelgesi</TabsTrigger>
          <TabsTrigger value="eklentiler">Eklentiler{addons.length ? " (" + addons.length + ")" : ""}</TabsTrigger>
        </TabsList></div>
        <TabsContent value="genel" className="mt-4 grid gap-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Rows rows={[
              ["Müşteri", <a key="c" href={adminLink.customer(o.user_id)} className={linkCls}>{d.customer}</a>],
              ["E-posta", o.contact_email],
              ["Alan adı", o.domain],
              ["Paket", d.product?.name],
              ["Döngü", o.cycle === "yillik" ? "Yıllık" : "Aylık"],
              ["İndirim kodu", o.coupon_code],
            ]} />
            <Rows rows={[
              ["Fatura", inv ? <span key="i"><a href={adminLink.invoice(inv.id)} className={linkCls}>{inv.number}</a> <StatusBadge status={inv.status} /></span> : "Fatura yok"],
              ["Hizmet", svc ? <span key="s"><a href={adminLink.service(svc.id)} className={linkCls}>{svc.domain}</a> <StatusBadge status={svc.status} /></span> : "Hizmet yok"],
              ["Sunucu", svc?.server_id ? "#" + svc.server_id : "Atanmadı"],
              ["Ara toplam", money(o.subtotal)],
              ["İndirim", Number(o.discount) > 0 ? "−" + money(o.discount) : "—"],
              ["KDV (%" + (Number(inv?.tax_rate) || 0) + ")", inv ? money(inv.tax_amount) : "—"],
              ["Toplam", <b key="t">{money(o.total)}</b>],
            ]} />
          </div>
          <div className="rounded-2xl border bg-card p-5">
            <p className="mb-2 text-sm font-bold">Yönetici notları</p>
            {o.admin_note ? <pre className="mb-3 whitespace-pre-wrap font-sans text-sm text-muted-foreground">{o.admin_note}</pre> : <p className="mb-3 text-sm text-muted-foreground">Henüz not yok.</p>}
            <label htmlFor="onote" className="sr-only">Not</label>
            <Textarea id="onote" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Not yazın…" rows={2} maxLength={1000} />
            <Button className="mt-2" size="sm" variant="outline" disabled={busy || !note.trim()} onClick={addNote}>Not ekle</Button>
          </div>
        </TabsContent>
        <TabsContent value="zaman" className="mt-4">
          <ol className="rounded-2xl border bg-card p-5">{events.map((e, i) => <Event key={i} title={e.t} text={e.d} at={e.at} tone={e.tone} />)}</ol>
        </TabsContent>
        <TabsContent value="eklentiler" className="mt-4">
          {addons.length === 0 && items.length === 0 ? <Empty title="Eklenti yok" text="Bu sipariş yalnız paketten oluşuyor." /> : (
            <div className="overflow-hidden rounded-2xl border bg-card text-sm">
              {addons.map((a) => <div key={a.id} className="grid grid-cols-[1fr_7rem] gap-3 border-b px-5 py-3"><span>{a.name} <span className="text-xs text-muted-foreground">({a.cycle === "yillik" ? "yıllık" : "aylık"})</span></span><span className="text-right font-semibold">{money(a.amount)}</span></div>)}
              {addons.length === 0 && <p className="p-5 text-muted-foreground">Bu siparişte eklenti seçilmedi.</p>}
              <div className="grid grid-cols-[1fr_7rem] gap-3 bg-muted/50 px-5 py-3 font-bold"><span>Eklenti toplamı</span><span className="text-right">{money(o.addons_total)}</span></div>
            </div>
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!ask} onOpenChange={(v) => { if (!v) setAsk(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ask === "pay" ? "Ödeme onaylansın ve hesap açılsın mı?" : "Hesap açılsın mı?"}</AlertDialogTitle>
            <AlertDialogDescription>{ask === "pay" ? "Fatura ödendi olur, ardından hesap bağlı panelde açılır. Gerçek tahsilat yapmaz." : "Hesap bağlı panelde gerçekten açılır."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction onClick={run}>Evet, devam et</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
