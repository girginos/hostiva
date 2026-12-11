import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { fmtDate, money } from "./api";
import { useLoad, StatusBadge } from "./common";
import { call, Opt, type P } from "./AdminShared";
import { Crumbs, Event, RecordState, Rows, linkCls } from "./AdminRecord";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";

const TABS = ["genel", "kalemler", "odeme", "gecmis"];
const dt = (v: unknown) => (v ? new Date(String(v)).toLocaleString("tr-TR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const ASK: Record<string, [string, string]> = {
  paid: ["Ödeme onaylansın mı?", "Fatura ödendi olur ve hizmetin vadesi ileri alınır. Hizmet askıdaysa ve vadesi geçmiş başka açık fatura yoksa panelde açılır. Gerçek tahsilat yapmaz."],
  unpay: ["Ödendi işareti geri alınsın mı?", "Fatura \"Ödenmedi\" olur ve hizmetin vadesi geri çekilir."],
};

export function AdminInvoiceDetail({ id, onExpired }: P & { id: string }) {
  const { data, error, loading, reload } = useLoad<any>("admin-invoices?id=" + encodeURIComponent(id), onExpired);
  const [tabQ, setTab] = useUrlState("tab", "genel");
  const tab = TABS.includes(tabQ) ? tabQ : "genel";
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<string | null>(null);
  const [cf, setCf] = useState<{ reason: string } | null>(null);
  const [rj, setRj] = useState<{ reason: string } | null>(null);
  const [rf, setRf] = useState<{ amount: string; reason: string; svc: string } | null>(null);

  const st = RecordState({ loading, error, data, retry: reload, what: "Fatura", listHref: "faturalar", listLabel: "Fatura" });
  if (st) return st;
  if (!data) return null;
  const inv = data.invoice;
  const items: any[] = inv.items || [];
  const refunded = Number(inv.refunded_amount) || 0;
  const open = inv.status === "odenmedi" || inv.status === "bildirildi";
  const remaining = Number(inv.amount) - refunded;

  const act = async (action: string, extra: any = {}) => {
    setBusy(true);
    const r = await call(onExpired, "admin-invoices?id=" + inv.id, "PUT", { action, ...extra });
    setBusy(false);
    if (!r) return false;
    if (action === "refund") toast.success(r.full ? "Tam iade kaydedildi (gerçek para gönderilmedi)." : "Kısmi iade kaydedildi (gerçek para gönderilmedi).");
    else if (action === "unpay") toast.success("Ödendi işareti geri alındı, vade geri çekildi.");
    else if (action === "paid") toast.success(r.unsuspended ? "Fatura ödendi, vade uzatıldı ve hizmet panelde açıldı." : "Fatura ödendi olarak işaretlendi, vade uzatıldı.");
    else toast.success(action === "reject" ? "Bildirim reddedildi." : "Fatura iptal edildi.");
    if (r.warning) toast.error(r.warning);
    reload();
    return true;
  };
  const confirm = () => { const a = ask; setAsk(null); if (a) act(a); };
  const doCancel = async () => {
    const reason = String(cf?.reason || "").trim();
    if (reason.length < 3) { toast.error("İptal nedenini yazın (en az 3 karakter)."); return; }
    if (await act("cancel", { reason })) setCf(null);
  };
  const doReject = async () => {
    const reason = String(rj?.reason || "").trim();
    if (reason.length < 3) { toast.error("Reddetme nedenini yazın (en az 3 karakter)."); return; }
    if (await act("reject", { reason })) setRj(null);
  };
  const doRefund = async () => {
    if (!rf) return;
    const a = Number(String(rf.amount).replace(",", "."));
    if (!(a > 0)) { toast.error("İade tutarını yazın."); return; }
    if (await act("refund", { amount: a, reason: rf.reason, service_action: rf.svc })) setRf(null);
  };

  const events = [
    { at: inv.created_at, t: "Fatura oluşturuldu", d: inv.number + " · " + money(inv.amount), tone: "bg-primary" },
    inv.notified_at && { at: inv.notified_at, t: "Müşteri ödeme bildirdi", d: inv.payment_note || "Not yazılmadı.", tone: "bg-sky-500" },
    inv.reject_reason && { at: "", t: "Ödeme bildirimi reddedildi", d: inv.reject_reason, tone: "bg-rose-500" },
    inv.reminded_at && { at: inv.reminded_at, t: "Hatırlatma gönderildi", d: "Müşterinin destek bildirimlerine düştü.", tone: "bg-amber-500" },
    inv.paid_at && { at: inv.paid_at, t: "Ödeme onaylandı", d: money(inv.amount), tone: "bg-emerald-500" },
    refunded > 0 && { at: inv.refunded_at, t: inv.status === "iade" ? "Tam iade" : "Kısmi iade", d: money(refunded) + (inv.refund_reason ? " · " + inv.refund_reason : ""), tone: "bg-fuchsia-500" },
    inv.status === "iptal" && { at: "", t: "Fatura iptal edildi", d: inv.cancel_reason || "", tone: "bg-rose-500" },
  ].filter(Boolean) as { at: string; t: string; d: string; tone: string }[];

  return (
    <div className="grid gap-5">
      <Crumbs list="Faturalar" listHref="faturalar" current={inv.number} />
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">{inv.number}</h2><StatusBadge status={inv.status} />{refunded > 0 && inv.status !== "iade" && <span className="rounded-full bg-fuchsia-500/15 px-2.5 py-0.5 text-xs font-semibold text-fuchsia-700 dark:text-fuchsia-300">Kısmen iade</span>}</div>
          <p className="text-sm text-muted-foreground">
            <a href={adminLink.customer(inv.user_id)} className={linkCls}>{inv.client_name}</a>
            {inv.service_id && <> · <a href={adminLink.service(inv.service_id)} className={linkCls}>{inv.domain || "Hizmet #" + inv.service_id}</a></>}
            {data.order_id && <> · <a href={adminLink.order(data.order_id)} className={linkCls}>Sipariş #{data.order_id}</a></>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {open && <Button disabled={busy} onClick={() => setAsk("paid")}>{inv.status === "bildirildi" ? "Ödemeyi onayla" : "Ödendi işaretle"}</Button>}
          {inv.status === "bildirildi" && <Button variant="outline" disabled={busy} onClick={() => setRj({ reason: "" })}>Bildirimi reddet</Button>}
          {open && <Button variant="outline" disabled={busy} onClick={() => setCf({ reason: "" })}>İptal et</Button>}
          {inv.status === "odendi" && remaining > 0 && <Button variant="outline" disabled={busy} onClick={() => setRf({ amount: String(remaining), reason: "", svc: "none" })}>İade et</Button>}
          {inv.status === "odendi" && !(refunded > 0) && <Button variant="outline" disabled={busy} onClick={() => setAsk("unpay")}>Ödenmedi'ye geri al</Button>}
        </div>
      </div>
      {inv.status === "bildirildi" && <p className="rounded-xl bg-sky-500/10 p-3 text-sm"><b>Müşteri notu ({fmtDate(inv.notified_at)}):</b> {inv.payment_note || "Not yazılmadı."}</p>}

      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto"><TabsList>
          <TabsTrigger value="genel">Genel bakış</TabsTrigger>
          <TabsTrigger value="kalemler">Kalemler{items.length ? " (" + items.length + ")" : ""}</TabsTrigger>
          <TabsTrigger value="odeme">Ödeme ve iade</TabsTrigger>
          <TabsTrigger value="gecmis">Geçmiş</TabsTrigger>
        </TabsList></div>
        <TabsContent value="genel" className="mt-4">
          <Rows rows={[
            ["Müşteri", <a key="c" href={adminLink.customer(inv.user_id)} className={linkCls}>{inv.client_name}</a>],
            ["Hizmet", inv.service_id ? <a key="s" href={adminLink.service(inv.service_id)} className={linkCls}>{inv.domain || "#" + inv.service_id}</a> : "—"],
            ["Fatura bilgileri", inv.bill_name ? inv.bill_name + " · " + (inv.bill_type === "kurumsal" ? "V.N. " + inv.bill_tax_no + (inv.bill_tax_office ? " (" + inv.bill_tax_office + ")" : "") : "T.C. " + inv.bill_tax_no) + " · " + inv.bill_address : "Girilmemiş (eski sipariş)"],
            ["Dönem", inv.period || ""],
            ["Vade tarihi", fmtDate(inv.due_date)],
            ["Oluşturma", fmtDate(inv.created_at)],
            ["Genel toplam", money(inv.amount)],
          ]} />
        </TabsContent>
        <TabsContent value="kalemler" className="mt-4">
          <div className="overflow-hidden rounded-2xl border bg-card text-sm">
            {items.length === 0 ? <p className="p-5 text-muted-foreground">Bu faturada ayrı kalem kaydı yok; toplam {money(inv.subtotal ?? inv.amount)}.</p> : items.map((it, i) => (
              <div key={i} className="grid grid-cols-[1fr_7rem] gap-3 border-b px-5 py-3"><span className={it.kind === "indirim" ? "text-emerald-600 dark:text-emerald-400" : ""}>{it.description}</span><span className="text-right font-semibold">{money(it.amount)}</span></div>
            ))}
            <div className="grid grid-cols-[1fr_7rem] gap-3 bg-muted/50 px-5 py-2 text-muted-foreground"><span>Ara toplam</span><span className="text-right">{money(inv.subtotal ?? inv.amount)}</span></div>
            <div className="grid grid-cols-[1fr_7rem] gap-3 bg-muted/50 px-5 py-2 text-muted-foreground"><span>KDV (%{inv.tax_rate ?? 0})</span><span className="text-right">{money(inv.tax_amount ?? 0)}</span></div>
            <div className="grid grid-cols-[1fr_7rem] gap-3 bg-muted/50 px-5 py-3 font-bold"><span>Genel toplam</span><span className="text-right">{money(inv.amount)}</span></div>
          </div>
        </TabsContent>
        <TabsContent value="odeme" className="mt-4 grid gap-3">
          <Rows rows={[
            ["Durum", <StatusBadge key="st" status={inv.status} />],
            ["Ödeme tarihi", inv.paid_at ? dt(inv.paid_at) : "—"],
            ["Müşteri bildirimi", inv.notified_at ? dt(inv.notified_at) + (inv.payment_note ? " · " + inv.payment_note : "") : "—"],
            ["İade edilen", refunded > 0 ? money(refunded) + (inv.refund_tax ? " (KDV payı " + money(inv.refund_tax) + ")" : "") : "—"],
            ["İade nedeni", inv.refund_reason || "—"],
            ["Kalan iade edilebilir", inv.status === "odendi" ? money(remaining) : "—"],
            ["İptal nedeni", inv.cancel_reason || "—"],
          ]} />
          <p className="rounded-xl bg-muted p-3 text-xs text-muted-foreground">İade işlemi yalnız kayıt tutar; müşteriye gerçek para gönderilmez, geri ödemeyi bankanızdan ayrıca yapın.</p>
        </TabsContent>
        <TabsContent value="gecmis" className="mt-4">
          <ol className="rounded-2xl border bg-card p-5">{events.map((e, i) => <Event key={i} title={e.t} text={e.d} at={dt(e.at)} tone={e.tone} />)}</ol>
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!ask} onOpenChange={(o) => { if (!o) setAsk(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{ask && ASK[ask][0]}</AlertDialogTitle><AlertDialogDescription>{ask && ASK[ask][1]}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction onClick={confirm}>Evet, devam et</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!cf} onOpenChange={(o) => { if (!o) setCf(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Faturayı iptal et: {inv.number}</DialogTitle></DialogHeader>
          <div className="grid gap-1"><Label htmlFor="cr">İptal nedeni (zorunlu, en az 3 karakter)</Label><Input id="cr" autoFocus value={cf?.reason || ""} maxLength={300} placeholder="Örn. müşteri talebi" onChange={(e) => setCf({ reason: e.target.value })} onKeyDown={(e) => e.key === "Enter" && doCancel()} /></div>
          <p className="text-xs text-muted-foreground">Neden müşterinin fatura detayında ve kayıtlarda görünür.</p>
          <DialogFooter><Button variant="outline" onClick={() => setCf(null)}>Vazgeç</Button><Button disabled={busy} onClick={doCancel}>Faturayı iptal et</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rj} onOpenChange={(o) => { if (!o) setRj(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Bildirim reddedilsin mi? {inv.number}</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Fatura yeniden "Ödenmedi" durumuna döner.</p>
          <div className="grid gap-1"><Label htmlFor="rjr">Reddetme nedeni (zorunlu, en az 3 karakter)</Label><Input id="rjr" autoFocus value={rj?.reason || ""} maxLength={300} placeholder="Örn. dekont bulunamadı" onChange={(e) => setRj({ reason: e.target.value })} onKeyDown={(e) => e.key === "Enter" && doReject()} /></div>
          <p className="text-xs text-muted-foreground">Neden müşterinin fatura detayında ve uyarısında görünür.</p>
          <DialogFooter><Button variant="outline" onClick={() => setRj(null)}>Vazgeç</Button><Button disabled={busy} onClick={doReject}>Bildirimi reddet</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rf} onOpenChange={(o) => { if (!o) setRf(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>İade kaydı</DialogTitle></DialogHeader>
          {rf && (
            <div className="grid gap-3">
              <p className="text-xs text-muted-foreground">Bu işlem yalnız kayıt tutar; gerçek para göndermez. Kalan iade edilebilir tutar: {money(remaining)}</p>
              <div className="grid gap-1"><Label htmlFor="ra">İade tutarı (₺)</Label><Input id="ra" inputMode="decimal" value={rf.amount} onChange={(e) => setRf({ ...rf, amount: e.target.value })} /></div>
              <div className="grid gap-1"><Label htmlFor="rr">Neden</Label><Input id="rr" value={rf.reason} maxLength={300} placeholder="İade nedeni" onChange={(e) => setRf({ ...rf, reason: e.target.value })} /></div>
              <div className="grid gap-1"><Label>Hizmet</Label><Opt value={rf.svc} onChange={(v) => setRf({ ...rf, svc: v })} items={[["none", "Hizmete dokunma"], ["suspend", "Panelde askıya al"], ["terminate", "Panelde sil ve feshet"]]} /></div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setRf(null)}>Vazgeç</Button><Button disabled={busy} onClick={doRefund}>İadeyi kaydet</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
