import { useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLoad } from "./common";
import { money } from "./api";
import { call, type P } from "./AdminShared";

export function InvoiceSettings({ onExpired, bank, billing, reload }: P & { bank: any; billing: any; reload: () => void }) {
  const [bf, setBf] = useState<any>(null);
  const saveBank = async () => { if (await call(onExpired, "admin-invoices?settings=bank", "PUT", bf, "Banka bilgileri kaydedildi.")) { setBf(null); reload(); } };
  const [gf, setGf] = useState<any>(null);
  const saveBilling = async () => { if (await call(onExpired, "admin-invoices?settings=billing", "PUT", { ...gf, tax_rate: Number(String(gf.tax_rate).replace(",", ".")) }, "Fatura ayarları kaydedildi.")) { setGf(null); reload(); } };
  const [running, setRunning] = useState(false);
  const [sum, setSum] = useState<any>(null);
  const run = async () => { setRunning(true); const r = await call(onExpired, "admin-billing", "POST", {}); setRunning(false); if (r && r !== true) { setSum(r); reload(); } };
  const bill = useLoad<any>("admin-billing", onExpired);
  const [reminding, setReminding] = useState(false);
  const remind = async () => {
    setReminding(true);
    const r = await call(onExpired, "admin-billing", "POST", { action: "remind" });
    setReminding(false);
    if (r && r !== true) { toast.success(r.reminded > 0 ? r.reminded + " müşteriye hatırlatma bırakıldı (" + r.reminder_invoices + " fatura)." : "Hatırlatılacak fatura yok (son 3 günde hatırlatılanlar tekrar gönderilmez)."); (r.errors || []).forEach((e: string) => toast.error(e)); bill.reload(); reload(); }
  };
  const pend: any[] = bill.data?.pending_notified || [];
  const [rj, setRj] = useState<{ id: any; reason: string } | null>(null);
  const doReject = async () => {
    if (!rj) return;
    const reason = rj.reason.trim();
    if (reason.length < 3) { toast.error("Reddetme nedenini yazın (en az 3 karakter)."); return; }
    if (await call(onExpired, "admin-invoices?id=" + rj.id, "PUT", { action: "reject", reason }, "Bildirim reddedildi, fatura yeniden ödenmedi.")) { setRj(null); bill.reload(); reload(); }
  };
  const decide = async (id: any, action: string) => { if (action === "reject") { setRj({ id, reason: "" }); return; } if (await call(onExpired, "admin-invoices?id=" + id, "PUT", { action }, action === "paid" ? "Ödeme onaylandı." : "Bildirim reddedildi, fatura yeniden ödenmedi.")) { bill.reload(); reload(); } };
  const bset = bill.data?.settings || { renew_days: 14, suspend_days: 5 };
  const [df, setDf] = useState<any>(null);
  const saveDays = async () => {
    const r = Number(df.renew_days), s = Number(df.suspend_days), oc = Number(df.order_cancel_days);
    if (!Number.isInteger(oc) || oc < 0 || oc > 90) { toast.error("Sipariş iptal günü 0 (kapalı) ile 90 arasında olmalı."); return; }
    if (!Number.isInteger(r) || r < 1 || r > 60) { toast.error("Fatura kesim günü 1 ile 60 arasında olmalı."); return; }
    if (!Number.isInteger(s) || s < 1 || s > 90) { toast.error("Askıya alma günü 1 ile 90 arasında olmalı."); return; }
    if (await call(onExpired, "admin-billing", "PUT", { renew_days: r, suspend_days: s, order_cancel_days: oc }, "Faturalama ayarları kaydedildi.")) { setDf(null); bill.reload(); }
  };
  return (
    <>
      <div className="rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold">Otomatik faturalama</p>
            <p className="text-sm text-muted-foreground">Vadeye <b>{bset.renew_days} gün</b> kala aktif hizmetlere yenileme faturası kesilir · vadesi <b>{bset.suspend_days} gün</b> geçen ödenmemiş faturanın hizmeti panelde askıya alınır · ödenince açılır. {Number(bset.order_cancel_days) > 0 ? <>Ödemesi gelmeyen yeni siparişler <b>{bset.order_cancel_days} gün</b> sonra iptal edilir. </> : <>Ödenmeyen siparişlerin otomatik iptali kapalı. </>}Yönetim paneli açıldığında bir kez kendiliğinden çalışır.</p>
          </div>
          <div className="flex gap-2">
            {!df && <Button variant="outline" onClick={() => setDf({ renew_days: String(bset.renew_days), suspend_days: String(bset.suspend_days), order_cancel_days: String(bset.order_cancel_days ?? 0) })}><Pencil className="size-4" /> Günleri düzenle</Button>}
            <Button onClick={run} disabled={running}>{running ? "Çalışıyor…" : "Faturalamayı çalıştır"}</Button>
          </div>
        </div>
        {df && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1"><Label>Fatura kesim günü (vadeden kaç gün önce, 1–60)</Label><Input type="number" min={1} max={60} value={df.renew_days} onChange={(e) => setDf({ ...df, renew_days: e.target.value })} /></div>
            <div className="grid gap-1"><Label>Askıya alma günü (vadeden kaç gün sonra, 1–90)</Label><Input type="number" min={1} max={90} value={df.suspend_days} onChange={(e) => setDf({ ...df, suspend_days: e.target.value })} /></div>
            <div className="grid gap-1 sm:col-span-2"><Label>Ödenmeyen siparişi iptal günü (0 = kapalı, en fazla 90)</Label><Input type="number" min={0} max={90} value={df.order_cancel_days} onChange={(e) => setDf({ ...df, order_cancel_days: e.target.value })} /><p className="text-xs text-muted-foreground">Hesabı henüz açılmamış ve faturası ödenmemiş sipariş bu süre sonunda iptal edilir; fatura iptal olur, indirim kodu hakkı geri verilir. Ödeme bildirilmiş siparişler iptal edilmez.</p></div>
            <div className="flex gap-2 sm:col-span-2"><Button onClick={saveDays}>Kaydet</Button><Button variant="outline" onClick={() => setDf(null)}>Vazgeç</Button></div>
          </div>
        )}
        {sum && (
          <div className="mt-4 grid gap-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              {[["Kesilen fatura", sum.created], ["Zaten kesilmiş", sum.skipped], ["Askıya alınan", sum.suspended], ["Açılan", sum.resumed], ["Hatırlatılan müşteri", sum.reminded || 0], ["İptal edilen sipariş", sum.orders_cancelled || 0]].map(([k, v]) => <div key={k as string} className="rounded-xl bg-muted p-3"><p className="text-2xl font-extrabold">{v as number}</p><p className="text-xs text-muted-foreground">{k}</p></div>)}
            </div>
            {(sum.details || []).length > 0 && <ul className="grid gap-1 text-sm">{sum.details.map((d: string, i: number) => <li key={i}>• {d}</li>)}</ul>}
            {(sum.errors || []).length > 0 && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-300">{sum.errors.map((d: string, i: number) => <p key={i}>{d}</p>)}</div>}
            {!sum.created && !sum.suspended && !sum.resumed && !sum.reminded && !(sum.errors || []).length && <p className="text-sm text-muted-foreground">Yapılacak işlem yok.</p>}
          </div>
        )}
      </div>
      <div className="rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-bold">Vade hatırlatmaları</p>
            <p className="text-sm text-muted-foreground">Vadesine <b>7 gün</b> kalan veya vadesi geçmiş ödenmemiş faturaların müşterisine tek bir destek bildirimi bırakır (e-posta/SMS gönderilmez). Aynı faturaya 3 günde bir hatırlatılır; faturalama çalışınca da aynı kural uygulanır. Ödeme alınınca müşterideki uyarı kalkar.</p>
            <p className="mt-1 text-sm font-semibold">{bill.data ? (bill.data.pending_reminders > 0 ? bill.data.pending_reminders + " müşteriye (" + bill.data.pending_reminder_invoices + " fatura) hatırlatma gönderilebilir." : "Şu an hatırlatılacak fatura yok.") : ""}</p>
          </div>
          <Button onClick={remind} disabled={reminding || (bill.data && !bill.data.pending_reminders)}>{reminding ? "Gönderiliyor…" : "Hatırlatma gönder"}</Button>
        </div>
      </div>
      <div className="rounded-2xl border bg-card p-5">
        <p className="font-bold">Onay bekleyen gecikmiş bildirimler{pend.length > 0 && <span className="ml-2 rounded-full bg-amber-500/20 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">{pend.length}</span>}</p>
        <p className="text-sm text-muted-foreground">Müşteri ödeme bildirdi ama vade geçti. Bu hizmetler kendiliğinden askıya alınmaz; karar sizde. Hatırlatma, faturalama çalışınca müşteriye bırakılır.</p>
        {pend.length === 0 ? <p className="mt-2 text-sm font-semibold">Onay bekleyen gecikmiş bildirim yok.</p> : (
          <div className="mt-3 overflow-hidden rounded-xl border">
            {pend.map((i: any) => (
              <div key={i.id} className="grid gap-2 border-b px-4 py-3 text-sm last:border-0 md:grid-cols-[1.2fr_1.2fr_1.2fr_7rem_6rem_11rem] md:items-center">
                <span className="font-semibold text-primary">{i.number}</span><span>{i.client_name || "—"}</span><span className="text-muted-foreground">{i.domain || "—"}</span>
                <span className="text-amber-700 dark:text-amber-300">{i.days_late} gün gecikti</span><span className="font-bold md:text-right">{money(i.amount)}</span>
                <div className="flex gap-2"><Button size="sm" onClick={() => decide(i.id, "paid")}>Onayla</Button><Button size="sm" variant="outline" onClick={() => decide(i.id, "reject")}>Reddet</Button></div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="font-bold">Fatura ayarları</p><p className="text-sm text-muted-foreground">Paket fiyatları KDV hariç kabul edilir; faturada ara toplam, KDV ve genel toplam ayrı yazılır. Numaralar <b>önek-yıl-sıra</b> biçiminde (örn. {(billing.invoice_prefix || "HST-")}{new Date().getFullYear()}-0001) verilir. Ayar yalnız yeni faturalara uygulanır; kesilmiş faturalar değişmez.</p></div>
          {!gf && <Button variant="outline" onClick={() => setGf({ tax_rate: String(billing.tax_rate ?? 20), invoice_prefix: billing.invoice_prefix || "HST-", company_name: billing.company_name || "", company_tax_no: billing.company_tax_no || "", company_address: billing.company_address || "" })}><Pencil className="size-4" /> Düzenle</Button>}
        </div>
        {gf ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[["tax_rate", "KDV oranı (%)"], ["invoice_prefix", "Fatura öneki"], ["company_name", "Firma ünvanı"], ["company_tax_no", "Vergi dairesi / vergi no"]].map(([k, l]) => <div key={k} className="grid gap-1"><Label>{l}</Label><Input value={gf[k]} maxLength={k === "invoice_prefix" ? 12 : 300} onChange={(e) => setGf({ ...gf, [k]: e.target.value })} /></div>)}
            <div className="grid gap-1 sm:col-span-2"><Label>Firma adresi</Label><Input value={gf.company_address} maxLength={300} onChange={(e) => setGf({ ...gf, company_address: e.target.value })} /></div>
            <div className="flex gap-2 sm:col-span-2"><Button onClick={saveBilling}>Kaydet</Button><Button variant="outline" onClick={() => setGf(null)}>Vazgeç</Button></div>
          </div>
        ) : (
          <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
            {[["KDV oranı", "%" + (billing.tax_rate ?? 20)], ["Fatura öneki", billing.invoice_prefix], ["Firma ünvanı", billing.company_name], ["Vergi no", billing.company_tax_no], ["Adres", billing.company_address]].map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="break-all font-semibold">{v || "—"}</dd></div>)}
          </dl>
        )}
      </div>
      <div className="rounded-2xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="font-bold">Banka (havale/EFT) bilgileri</p><p className="text-sm text-muted-foreground">Müşteriler fatura detayında bu bilgileri görür.</p></div>
          {!bf && <Button variant="outline" onClick={() => setBf({ bank_name: bank.bank_name || "", bank_holder: bank.bank_holder || "", bank_iban: bank.bank_iban || "", bank_note: bank.bank_note || "" })}><Pencil className="size-4" /> Düzenle</Button>}
        </div>
        {bf ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[["bank_name", "Banka adı"], ["bank_holder", "Hesap sahibi"], ["bank_iban", "IBAN"], ["bank_note", "Müşteriye not"]].map(([k, l]) => <div key={k} className="grid gap-1"><Label>{l}</Label><Input value={bf[k]} maxLength={300} onChange={(e) => setBf({ ...bf, [k]: e.target.value })} /></div>)}
            <div className="flex gap-2 sm:col-span-2"><Button onClick={saveBank}>Kaydet</Button><Button variant="outline" onClick={() => setBf(null)}>Vazgeç</Button></div>
          </div>
        ) : (
          <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
            {[["Banka", bank.bank_name], ["Hesap sahibi", bank.bank_holder], ["IBAN", bank.bank_iban], ["Not", bank.bank_note]].map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="break-all font-semibold">{v || "—"}</dd></div>)}
          </dl>
        )}
      </div>
      <Dialog open={!!rj} onOpenChange={(o) => { if (!o) setRj(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Bildirim reddedilsin mi?</DialogTitle></DialogHeader>
          <div className="grid gap-1"><Label htmlFor="rjn">Reddetme nedeni (zorunlu, en az 3 karakter)</Label><Input id="rjn" autoFocus value={rj?.reason || ""} maxLength={300} placeholder="Örn. dekont bulunamadı" onChange={(e) => setRj(rj && { ...rj, reason: e.target.value })} onKeyDown={(e) => e.key === "Enter" && doReject()} /></div>
          <p className="text-xs text-muted-foreground">Neden müşterinin fatura detayında ve uyarısında görünür.</p>
          <DialogFooter><Button variant="outline" onClick={() => setRj(null)}>Vazgeç</Button><Button onClick={doReject}>Bildirimi reddet</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
