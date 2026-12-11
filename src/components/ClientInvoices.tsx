import { useState } from "react";
import { Printer, Send, Landmark, ReceiptText, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { api, fmtDate, money } from "./api";
import { StatusBadge } from "./common";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";

const TABS = ["genel", "kalemler", "odeme"];
const link = "font-semibold text-primary hover:underline";
const cycleOf = (c: string) => (c === "yillik" ? "Yıllık" : "Aylık");

function Items({ inv }: { inv: any }) {
  const items: any[] = inv.items || [];
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="grid grid-cols-[1fr_7rem] gap-3 bg-muted px-4 py-2 text-xs font-bold uppercase text-muted-foreground"><span>Kalem</span><span className="text-right">Tutar</span></div>
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-[1fr_7rem] gap-3 border-t px-4 py-3 text-sm first:border-0">
          <span className={it.kind === "indirim" ? "font-semibold text-emerald-600 dark:text-emerald-400" : ""}>{it.description}</span>
          <span className={"text-right font-semibold " + (Number(it.amount) < 0 ? "text-emerald-600 dark:text-emerald-400" : "")}>{money(it.amount)}</span>
        </div>
      ))}
      {!items.length && <div className="grid grid-cols-[1fr_7rem] gap-3 px-4 py-3 text-sm"><span><b>{inv.product_name || "Hosting hizmeti"}</b> — {cycleOf(inv.cycle)} hosting<br /><span className="text-muted-foreground">{inv.domain}</span></span><span className="text-right font-semibold">{money(inv.subtotal ?? inv.amount)}</span></div>}
      <div className="grid grid-cols-[1fr_7rem] gap-3 border-t px-4 py-2 text-sm"><span className="text-right text-muted-foreground">Ara toplam</span><span className="text-right">{money(inv.subtotal ?? inv.amount)}</span></div>
      <div className="grid grid-cols-[1fr_7rem] gap-3 px-4 py-2 text-sm"><span className="text-right text-muted-foreground">KDV (%{Number(inv.tax_rate ?? 0)})</span><span className="text-right">{money(inv.tax_amount ?? 0)}</span></div>
      <div className="grid grid-cols-[1fr_7rem] gap-3 border-t bg-muted/50 px-4 py-3 text-sm"><span className="text-right font-bold">Genel toplam</span><span className="text-right text-lg font-extrabold text-primary">{money(inv.amount)}</span></div>
    </div>
  );
}

export function InvoiceNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <ReceiptText className="size-10 text-muted-foreground" />
      <h2 className="text-xl font-extrabold">Fatura bulunamadı</h2>
      <p className="text-sm text-muted-foreground">Bu numaraya ait bir faturanız yok.</p>
      <a href="#/panel/faturalar"><Button variant="outline">Faturalarıma dön</Button></a>
    </div>
  );
}

export function InvoiceList({ invoices }: { invoices: any[] }) {
  const [st, setSt] = useUrlState("durum", "hepsi");
  const rows = st === "hepsi" ? invoices : invoices.filter((i) => i.status === st);
  const label: Record<string, string> = { odenmedi: "Ödenmedi", bildirildi: "Ödeme bildirildi", odendi: "Ödendi", iptal: "İptal", iade: "İade edildi" };
  return (
    <div className="grid gap-4">
      <DataTable rows={rows} rowKey={(i: any) => i.id} rowHref={(i: any) => "#/panel/invoices/" + i.id} searchText={(i: any) => i.number + " " + (i.domain || "") + " " + (label[i.status] || "")} searchPlaceholder="Fatura no veya alan adı ara" pageSize={10}
        activeFilters={st !== "hepsi" ? [{ label: "Durum: " + (label[st] || st), clear: () => setSt("hepsi") }] : []}
        filters={
          <select value={st} onChange={(e) => setSt(e.target.value)} aria-label="Durum filtresi" className="h-11 rounded-md border bg-card px-3 text-sm md:h-9">
            <option value="hepsi">Tüm durumlar</option>
            {Object.entries(label).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        }
        empty={{ title: "Fatura yok", text: "Sipariş verdiğinizde faturalarınız burada listelenir.", action: <a href="#/panel/yeni-hizmet"><Button>Paket seç</Button></a> }}
        columns={[
          { key: "n", header: "Fatura no", cell: (i: any) => <a href={"#/panel/invoices/" + i.id} className={link}>{i.number}</a> },
          { key: "h", header: "Hizmet", hideOnMobile: true, cell: (i: any) => i.service_id ? <a href={"#/panel/services/" + i.service_id} onClick={(e) => e.stopPropagation()} className={link}>{i.domain || "Hizmet #" + i.service_id}</a> : "—" },
          { key: "v", header: "Vade", hideOnMobile: true, cell: (i: any) => fmtDate(i.due_date) },
          { key: "t", header: "Tutar", align: "right", cell: (i: any) => money(i.amount) },
          { key: "s", header: "Durum", cell: (i: any) => <StatusBadge status={i.status} /> },
        ]} />
      <p className="rounded-2xl bg-muted p-4 text-sm text-muted-foreground">Ödeme havale/EFT ile alınır. Faturayı açıp "Ödeme bildirimi" sekmesinden banka bilgilerini görün; ödemeden sonra dekont notunuzu gönderin. Onay yönetici tarafından yapılır.</p>
    </div>
  );
}

export function InvoicePage({ inv, bank, billing, user, reload, onExpired }: { inv: any; bank: any; billing?: any; user: any; reload: () => void; onExpired: () => void }) {
  const [tabQ, setTab] = useUrlState("tab", "genel");
  const tab = TABS.includes(tabQ) ? tabQ : "genel";
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const payable = inv.status === "odenmedi" || inv.status === "bildirildi";
  const hasBank = bank && (bank.bank_name || bank.bank_iban || bank.bank_holder);

  const send = async () => {
    if (note.trim().length < 3) { setErr("Gönderen adı, saat veya dekont numarasını yazın (en az 3 karakter)."); return; }
    setErr(""); setBusy(true);
    try { await api("my", "POST", { action: "notify", invoice_id: inv.id, note }); toast.success("Ödeme bildiriminiz alındı; yönetici onaylayacak."); setNote(""); reload(); setTab("genel"); }
    catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); }
    finally { setBusy(false); }
  };

  const info: [string, React.ReactNode][] = [
    ["Müşteri", user.name],
    ["Hizmet", inv.service_id ? <a href={"#/panel/services/" + inv.service_id} className={link}>{inv.domain || "Hizmet #" + inv.service_id}</a> : "—"],
    ["Ödeme döngüsü", cycleOf(inv.cycle)],
    ["Düzenleme tarihi", fmtDate(inv.created_at)], ["Vade tarihi", fmtDate(inv.due_date)],
    ...(inv.bill_name ? [["Fatura bilgileri", inv.bill_name + " · " + (inv.bill_type === "kurumsal" ? "V.N. " + inv.bill_tax_no + (inv.bill_tax_office ? " (" + inv.bill_tax_office + ")" : "") : "T.C. " + inv.bill_tax_no) + " · " + inv.bill_address]] as [string, React.ReactNode][] : []),
    ["Ödeme tarihi", inv.paid_at ? fmtDate(inv.paid_at) : "—"], ["Bildirim tarihi", inv.notified_at ? fmtDate(inv.notified_at) : "—"],
  ];

  return (
    <div className="grid gap-5">
      <Breadcrumb className="no-print">
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href="#/panel/faturalar">Faturalarım</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>{inv.number}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="no-print flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">{inv.number}</h2><StatusBadge status={inv.status} /></div>
          <p className="mt-1 text-sm text-muted-foreground">{money(inv.amount)} · vade {fmtDate(inv.due_date)}{inv.domain ? " · " + inv.domain : ""}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {inv.status === "odenmedi" && <Button onClick={() => setTab("odeme")}><Send className="size-4" /> Ödeme bildir</Button>}
          <Button variant="outline" onClick={() => window.print()}><Printer className="size-4" /> Yazdır / PDF</Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="no-print">
        <div className="overflow-x-auto"><TabsList>
          <TabsTrigger value="genel">Genel bakış</TabsTrigger>
          <TabsTrigger value="kalemler">Kalemler</TabsTrigger>
          <TabsTrigger value="odeme">Ödeme bildirimi</TabsTrigger>
        </TabsList></div>

        <TabsContent value="genel" className="mt-4 grid gap-4">
          <dl className="divide-y rounded-2xl border bg-card px-5">
            {info.map(([k, v]) => <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5 text-sm sm:grid-cols-[11rem_1fr]"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words font-semibold">{v}</dd></div>)}
          </dl>
          {Number(inv.refunded_amount) > 0 && <p className="rounded-xl bg-fuchsia-500/10 p-3 text-sm"><b>İade kaydı:</b> {money(inv.refunded_amount)}{inv.refund_reason ? " · " + String(inv.refund_reason).split("\n").pop() : ""}</p>}
          {inv.status === "iptal" && <p className="rounded-xl bg-muted p-3 text-sm">Bu fatura iptal edildi.{inv.cancel_reason ? " Neden: " + inv.cancel_reason : ""}</p>}
          {inv.payment_note && <p className="rounded-xl bg-muted p-3 text-sm"><b>Dekont notunuz:</b> {inv.payment_note}</p>}
          {inv.status === "odenmedi" && inv.reject_reason && <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300" role="alert"><b>Bildiriminiz reddedildi:</b> {inv.reject_reason}</p>}
          {inv.status === "bildirildi" && <p className="rounded-xl bg-sky-500/10 p-3 text-sm">Ödemeniz bildirildi, yönetici onayı bekleniyor. Onaylanınca fatura Ödendi olur ve askıdaki hizmetiniz açılır.</p>}
          {inv.status === "odendi" && <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-3 text-sm"><CheckCircle2 className="size-4 text-emerald-600" /> Bu fatura ödendi.</p>}
        </TabsContent>

        <TabsContent value="kalemler" className="mt-4"><Items inv={inv} /></TabsContent>

        <TabsContent value="odeme" className="mt-4">
          {!payable ? (
            <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">Bu fatura için ödeme bildirimi gerekmiyor.</p>
          ) : (
            <div className="grid gap-4 rounded-2xl border bg-card p-5 text-sm">
              <p className="flex items-center gap-2 font-bold"><Landmark className="size-4 text-primary" /> Havale / EFT ile öde</p>
              <p className="text-muted-foreground">Kartla online ödeme yoktur; ödeme havale/EFT ile alınır ve yönetici onaylar.</p>
              <ol className="grid gap-3">
                <li className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">1</span>
                  <div className="min-w-0 flex-1"><p className="font-semibold">Tutarı hesaba gönderin: {money(inv.amount)}</p>
                    {hasBank ? (
                      <dl className="mt-2 grid gap-1">
                        {[["Banka", bank.bank_name], ["Hesap sahibi", bank.bank_holder], ["IBAN", bank.bank_iban]].filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="break-all font-semibold">{v}</dd></div>)}
                      </dl>
                    ) : <p className="mt-1 text-muted-foreground">Banka bilgileri henüz girilmedi. Lütfen destek talebi açın.</p>}
                    {bank?.bank_note && <p className="mt-2 text-muted-foreground">{bank.bank_note}</p>}
                  </div></li>
                <li className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">2</span>
                  <div><p className="font-semibold">Açıklama kısmına fatura numarasını yazın</p><p className="mt-1 break-all rounded-md bg-muted px-2 py-1 font-mono font-bold">{inv.number}</p></div></li>
                <li className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">3</span>
                  <div><p className="font-semibold">Ödemeyi bildirin</p><p className="text-muted-foreground">Aşağıdaki forma gönderen adı, saat ve dekont numarasını yazın. Onaylanınca fatura Ödendi olur.</p></div></li>
              </ol>
              {inv.status === "odenmedi" ? (
                <div className="grid gap-2 rounded-xl border bg-muted/40 p-4">
                  <Label htmlFor="pnote">Dekont notu</Label>
                  <Textarea id="pnote" value={note} onChange={(e) => { setNote(e.target.value); setErr(""); }} maxLength={500} rows={3} aria-invalid={!!err} placeholder="Örn. Ali Yılmaz adına 14:32'de EFT yapıldı, dekont no 123456" />
                  {err && <p className="text-xs text-rose-600 dark:text-rose-300" role="alert">{err}</p>}
                  <div><Button disabled={busy} onClick={send}><Send className="size-4" /> {busy ? "Gönderiliyor…" : "Ödeme bildirdim"}</Button></div>
                </div>
              ) : <p className="rounded-xl bg-sky-500/10 p-3">Ödemeniz bildirildi, yönetici onayı bekleniyor.</p>}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <div id="invoice-print" className="hidden rounded-2xl border bg-card p-6 print:block">
        <p className="text-sm font-bold uppercase text-muted-foreground">Fatura</p>
        <h2 className="text-2xl font-extrabold">{inv.number}</h2>
        {billing?.company_name && <p className="mt-1 text-sm"><b>{billing.company_name}</b>{billing.company_tax_no ? " · V.N. " + billing.company_tax_no : ""}{billing.company_address ? " · " + billing.company_address : ""}</p>}
        <dl className="mt-4 grid gap-x-6 sm:grid-cols-2">
          {info.map(([k, v]) => <div key={k} className="grid grid-cols-[9rem_1fr] border-b py-1.5 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{typeof v === "string" ? v : inv.domain || "—"}</dd></div>)}
        </dl>
        <div className="mt-5"><Items inv={inv} /></div>
        <p className="mt-3 text-sm">Durum: <b>{({ odenmedi: "Ödenmedi", bildirildi: "Ödeme bildirildi", odendi: "Ödendi", iptal: "İptal", iade: "İade edildi" } as any)[inv.status] || inv.status}</b></p>
      </div>
    </div>
  );
}

const dayDiff = (d: string) => { const a = new Date(String(d).slice(0, 10) + "T00:00:00"); const t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((a.getTime() - t.getTime()) / 86400000); };

export function invoiceAlerts(invoices: any[], services: any[], SUSPEND_DAYS: number) {
  const out: { inv: any; tone: "red" | "amber"; rank: number; title: string; text: string }[] = [];
  for (const i of invoices) {
    if (i.status !== "odenmedi") continue;
    const d = dayDiff(i.due_date);
    const svc = services.find((s) => String(s.id) === String(i.service_id));
    const rejected = !!i.notified_at;
    const tail = " " + i.number + " · " + money(i.amount) + (i.domain ? " · " + i.domain : "");
    if (d < 0 && svc?.status === "askida") out.push({ inv: i, tone: "red", rank: 0, title: "Hizmetiniz askıya alındı", text: "Vadesi geçen fatura ödenmedi." + tail + ". Ödeme onaylanınca hizmet yeniden açılır." });
    else if (rejected) out.push({ inv: i, tone: "red", rank: 1, title: "Ödeme bildiriminiz reddedildi", text: (i.reject_reason ? "Neden: " + i.reject_reason + ". Ödemeyi kontrol edip yeniden bildirin." : "Dekontunuz doğrulanamadı; ödemeyi kontrol edip yeniden bildirin.") + tail + " · vade " + fmtDate(i.due_date) });
    else if (d < 0) { const left = SUSPEND_DAYS + d; out.push({ inv: i, tone: "red", rank: 2, title: left > 0 ? "Hizmetiniz " + left + " gün içinde askıya alınacak" : "Hizmetiniz askıya alınmak üzere", text: -d + " gün gecikmiş fatura:" + tail }); }
    else if (d <= 7) out.push({ inv: i, tone: "amber", rank: 3, title: d === 0 ? "Fatura vadesi bugün" : "Fatura vadesine " + d + " gün kaldı", text: tail.trim() + " · vade " + fmtDate(i.due_date) });
  }
  return out.sort((a, b) => a.rank - b.rank);
}
