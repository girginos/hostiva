import { useState } from "react";
import { PackageSearch, XCircle, Copy, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, fmtDate, money } from "./api";
import { useLoad, ErrorBox } from "./common";
import { OrderBadge, Timeline } from "./Orders";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";
import { Skeleton } from "@/components/ui/skeleton";

const link = "font-semibold text-primary hover:underline";
const TABS = ["genel", "zaman", "eklentiler"];
const GROUPS: Record<string, string[]> = { beklemede: ["beklemede", "odeme_bekleniyor"], aktif: ["aktif", "kuruluyor"], iptal: ["iptal"], iade: ["iade"] };
const GLABEL: Record<string, string> = { beklemede: "Beklemede", aktif: "Aktif", iptal: "İptal", iade: "İade" };

function OrderNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <PackageSearch className="size-10 text-muted-foreground" />
      <h2 className="text-xl font-extrabold">Sipariş bulunamadı</h2>
      <p className="text-sm text-muted-foreground">Bu numaraya ait bir siparişiniz yok.</p>
      <a href="#/panel/siparisler"><Button variant="outline">Siparişlerime dön</Button></a>
    </div>
  );
}

function OrderList({ orders }: { orders: any[] }) {
  const [st, setSt] = useUrlState("durum", "hepsi");
  const rows = st === "hepsi" ? orders : orders.filter((o) => (GROUPS[st] || []).includes(o.status));
  return (
    <DataTable rows={rows} rowKey={(o: any) => o.id} rowHref={(o: any) => "#/panel/orders/" + o.id} searchText={(o: any) => "#" + o.id + " " + (o.product || "") + " " + (o.domain || "") + " " + (o.invoice_number || "")} searchPlaceholder="Paket, alan adı veya fatura ara" pageSize={10}
      activeFilters={st !== "hepsi" ? [{ label: "Durum: " + (GLABEL[st] || st), clear: () => setSt("hepsi") }] : []}
      filters={
        <select value={st} onChange={(e) => setSt(e.target.value)} aria-label="Durum filtresi" className="h-11 rounded-md border bg-card px-3 text-sm md:h-9">
          <option value="hepsi">Tüm durumlar</option>
          {Object.entries(GLABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      }
      empty={{ title: "Henüz siparişiniz yok", text: "Bir hosting paketi sipariş ettiğinizde burada görünür.", action: <a href="#/panel/yeni-hizmet"><Button><Plus className="size-4" /> Paketlere göz at</Button></a> }}
      columns={[
        { key: "n", header: "Sipariş", cell: (o: any) => <a href={"#/panel/orders/" + o.id} className={link}>#{o.id}</a> },
        { key: "p", header: "Paket", cell: (o: any) => <span className="font-semibold">{o.product}</span> },
        { key: "d", header: "Alan adı", hideOnMobile: true, cell: (o: any) => o.service_id ? <a href={"#/panel/services/" + o.service_id} onClick={(e) => e.stopPropagation()} className={link}>{o.domain}</a> : o.domain },
        { key: "f", header: "Fatura", hideOnMobile: true, cell: (o: any) => o.invoice_id && o.invoice_number ? <a href={"#/panel/invoices/" + o.invoice_id} onClick={(e) => e.stopPropagation()} className={link}>{o.invoice_number}</a> : "—" },
        { key: "t", header: "Toplam", align: "right", cell: (o: any) => money(o.total) },
        { key: "s", header: "Durum", cell: (o: any) => <OrderBadge status={o.status} /> },
      ]} />
  );
}

function OrderPage({ o, invoice, reload, onExpired }: { o: any; invoice: any; reload: () => void; onExpired: () => void }) {
  const [tabQ, setTab] = useUrlState("tab", "genel");
  const tab = TABS.includes(tabQ) ? tabQ : "genel";
  const [busy, setBusy] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [refund, setRefund] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const send = async (body: any, ok: string) => {
    setBusy(true);
    try { await api("my", "POST", body); toast.success(ok); setCancel(false); setRefund(false); setMsg(""); reload(); }
    catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); }
    finally { setBusy(false); }
  };
  const canCancel = o.status === "odeme_bekleniyor" && o.invoice_status === "odenmedi";
  const canRefund = o.invoice_status === "odendi" && (o.status === "aktif" || o.status === "kuruluyor");
  const items: any[] = invoice?.items || [];
  const addons = items.filter((i) => i.kind === "eklenti");
  const discounts = items.filter((i) => i.kind === "indirim");
  const rows: [string, React.ReactNode][] = [
    ["Paket", o.product], ["Alan adı", o.service_id ? <a href={"#/panel/services/" + o.service_id} className={link}>{o.domain}</a> : o.domain],
    ["Ödeme döngüsü", o.cycle === "yillik" ? "Yıllık" : "Aylık"],
    ["Fatura", o.invoice_id && o.invoice_number ? <a href={"#/panel/invoices/" + o.invoice_id} className={link}>{o.invoice_number}</a> : "—"],
    ["Toplam (KDV dahil)", money(o.total)], ["İndirim kodu", o.coupon_code ? o.coupon_code + " · −" + money(o.discount) : "—"],
    ["İletişim e-postası", o.contact_email || "—"], ["Sipariş tarihi", fmtDate(o.created_at)],
  ];
  const copy = async () => { try { await navigator.clipboard.writeText(o.tracking_code); toast.success("Takip kodu kopyalandı."); } catch { toast.error("Kopyalanamadı, kodu elle seçin."); } };

  return (
    <div className="grid gap-5">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href="#/panel/siparisler">Siparişlerim</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Sipariş #{o.id}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">Sipariş #{o.id}</h2><OrderBadge status={o.status} /></div>
          <p className="mt-1 text-sm text-muted-foreground">{o.product} · {o.domain} · {money(o.total)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCancel && <Button variant="outline" onClick={() => setCancel(true)}><XCircle className="size-4" /> Siparişi iptal et</Button>}
          {canRefund && <Button variant="outline" onClick={() => setRefund(true)}>İade talep et</Button>}
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto"><TabsList>
          <TabsTrigger value="genel">Genel bakış</TabsTrigger>
          <TabsTrigger value="zaman">Zaman çizelgesi</TabsTrigger>
          <TabsTrigger value="eklentiler">Eklentiler{addons.length ? " (" + addons.length + ")" : ""}</TabsTrigger>
        </TabsList></div>

        <TabsContent value="genel" className="mt-4 grid gap-4">
          <dl className="divide-y rounded-2xl border bg-card px-5">
            {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5 text-sm sm:grid-cols-[11rem_1fr]"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words font-semibold">{v}</dd></div>)}
          </dl>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-muted p-4">
            <div><p className="text-xs font-bold uppercase text-muted-foreground">Takip kodu</p><p className="break-all font-mono text-lg font-extrabold tracking-wider">{o.tracking_code || "—"}</p></div>
            {o.tracking_code && <Button size="sm" variant="outline" onClick={copy}><Copy className="size-4" /> Kopyala</Button>}
          </div>
          {Number(o.refunded_amount) > 0 && <p className="rounded-xl bg-fuchsia-500/10 p-3 text-sm">Bu sipariş için {money(o.refunded_amount)} iade kaydedildi.</p>}
        </TabsContent>

        <TabsContent value="zaman" className="mt-4"><div className="rounded-2xl border bg-card p-5"><Timeline steps={o.steps || []} /></div></TabsContent>

        <TabsContent value="eklentiler" className="mt-4">
          {addons.length === 0 ? <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">Bu siparişe eklenti seçilmedi.</p> : (
            <div className="overflow-hidden rounded-2xl border bg-card">
              <div className="grid grid-cols-[1fr_7rem] gap-3 bg-muted px-4 py-2 text-xs font-bold uppercase text-muted-foreground"><span>Eklenti</span><span className="text-right">Tutar (KDV hariç)</span></div>
              {addons.map((a, i) => <div key={i} className="grid grid-cols-[1fr_7rem] gap-3 border-t px-4 py-3 text-sm first:border-0"><span>{String(a.description).replace(/^Eklenti:\s*/, "")}</span><span className="text-right font-semibold">{money(a.amount)}</span></div>)}
              {discounts.map((a, i) => <div key={"d" + i} className="grid grid-cols-[1fr_7rem] gap-3 border-t px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400"><span>{a.description}</span><span className="text-right font-semibold">{money(a.amount)}</span></div>)}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog open={cancel} onOpenChange={setCancel}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Sipariş iptal edilsin mi?</AlertDialogTitle><AlertDialogDescription>Henüz ödeme yapmadığınız için sipariş ve faturası iptal edilir. Bu işlem geri alınamaz.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); send({ action: "cancel_order", order_id: o.id }, "Sipariş iptal edildi."); }}>{busy ? "İptal ediliyor…" : "Evet, iptal et"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={refund} onOpenChange={setRefund}>
        <DialogContent>
          <DialogHeader><DialogTitle>İade talebi</DialogTitle><DialogDescription>Talebiniz destek talebi olarak açılır. İade onaylanırsa ödeme ekibimiz ayrıca yapar.</DialogDescription></DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="rf">İade nedeniniz</Label>
            <Textarea id="rf" rows={4} value={msg} maxLength={500} aria-invalid={!!err} onChange={(e) => { setMsg(e.target.value); setErr(""); }} />
            {err && <p className="text-xs text-rose-600 dark:text-rose-300" role="alert">{err}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRefund(false)}>Vazgeç</Button>
            <Button disabled={busy} onClick={() => { if (msg.trim().length < 10) { setErr("Nedeninizi en az 10 karakterle yazın."); return; } send({ action: "refund_request", order_id: o.id, message: msg }, "İade talebiniz destek talebi olarak açıldı."); }}>Talebi gönder</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ClientOrders({ route, invoices, onExpired }: { route: string; invoices: any[]; onExpired: () => void }) {
  const { data, error, loading, reload } = useLoad<any>("order-track", onExpired);
  const id = (route.match(/^\/panel\/orders\/([^/?]+)/) || [])[1];
  if (loading && !data) return <div className="grid gap-3"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 w-full" /></div>;
  if (error && !data) return <ErrorBox message={error} retry={reload} />;
  const orders: any[] = data?.orders || [];
  if (id) {
    const o = orders.find((x) => String(x.id) === id);
    if (!o) return <OrderNotFound />;
    return <OrderPage o={o} invoice={invoices.find((i) => String(i.id) === String(o.invoice_id))} reload={reload} onExpired={onExpired} />;
  }
  return <OrderList orders={orders} />;
}
