import { useState } from "react";
import { motion } from "motion/react";
import { Check, Circle, CircleCheck, Landmark, Printer, Search, XCircle, Copy, PackageSearch } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, fmtDate, money } from "./api";
import { useLoad, Loading, ErrorBox, Empty } from "./common";

export const ORDER_STATUS: Record<string, { l: string; cls: string }> = {
  beklemede: { l: "Beklemede", cls: "bg-slate-500/15 text-slate-700 dark:text-slate-300" },
  odeme_bekleniyor: { l: "Ödeme bekleniyor", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
  kuruluyor: { l: "Kuruluyor", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-300" },
  aktif: { l: "Aktif", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  iptal: { l: "İptal", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  iade: { l: "İade edildi", cls: "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300" },
};

export function OrderBadge({ status }: { status: string }) {
  const s = ORDER_STATUS[status] || ORDER_STATUS.beklemede;
  return <span className={"inline-flex w-fit rounded-full px-2.5 py-0.5 text-xs font-bold " + s.cls}>{s.l}</span>;
}

export function Timeline({ steps }: { steps: any[] }) {
  return (
    <ol className="grid gap-0">
      {steps.map((s, i) => {
        const bad = s.key === "iptal";
        return (
          <li key={s.key} className="relative grid grid-cols-[2rem_1fr] gap-3 pb-5 last:pb-0">
            {i < steps.length - 1 && <span className={"absolute left-[0.9rem] top-7 h-[calc(100%-1.75rem)] w-0.5 " + (s.done ? "bg-emerald-500/60" : "bg-border")} />}
            <span className={"grid size-7 place-items-center rounded-full " + (bad ? "bg-rose-500/15 text-rose-600" : s.done ? "bg-emerald-500/15 text-emerald-600" : "bg-muted text-muted-foreground")}>
              {bad ? <XCircle className="size-5" /> : s.done ? <CircleCheck className="size-5" /> : <Circle className="size-4" />}
            </span>
            <div>
              <p className={"text-sm font-bold " + (s.done ? "" : "text-muted-foreground")}>{s.label}</p>
              <p className="text-sm text-muted-foreground">{s.detail}</p>
              {s.at && <p className="mt-0.5 text-xs text-muted-foreground">{fmtDate(s.at)}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function CopyCode({ code }: { code: string }) {
  return (
    <button type="button" onClick={() => { try { navigator.clipboard.writeText(code); toast.success("Takip kodu kopyalandı."); } catch { toast.error("Kopyalanamadı."); } }} className="no-print inline-flex items-center gap-1 text-xs font-semibold text-primary"><Copy className="size-3.5" /> Kopyala</button>
  );
}

export function OrderConfirm({ r }: { r: any }) {
  const s = r.summary || {};
  const bank = r.bank || {};
  const hasBank = bank.bank_name || bank.bank_iban || bank.bank_holder;
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="no-print mb-6 flex items-center gap-3">
        <span className="grid size-12 place-items-center rounded-full bg-emerald-500/15 text-emerald-600"><Check className="size-7" /></span>
        <div><h1 className="text-3xl font-extrabold">Siparişiniz alındı</h1><p className="text-muted-foreground">Ödemeniz onaylanınca hesabınız kurulur.</p></div>
      </div>
      <div id="invoice-print" className="grid gap-5 rounded-3xl border bg-card p-7">
        <div className="grid gap-3 rounded-2xl bg-muted p-5 sm:grid-cols-2">
          <div><p className="text-xs font-bold uppercase text-muted-foreground">Takip kodu</p><p className="mt-1 break-all font-mono text-xl font-extrabold tracking-wider">{s.tracking_code || "—"}</p>{s.tracking_code && <CopyCode code={s.tracking_code} />}</div>
          <div><p className="text-xs font-bold uppercase text-muted-foreground">Fatura no</p><p className="mt-1 text-xl font-extrabold">{s.invoice_number}</p><p className="text-xs text-muted-foreground">Son ödeme: {fmtDate(s.due_date)}</p></div>
        </div>
        <div>
          <p className="font-bold">{s.product} · {s.cycle === "yillik" ? "Yıllık" : "Aylık"}</p>
          <p className="text-sm text-muted-foreground">Alan adı: {s.domain}</p>
        </div>
        <div className="overflow-hidden rounded-xl border text-sm">
          {(s.items || []).map((it: any, i: number) => (
            <div key={i} className="grid grid-cols-[1fr_7rem] gap-3 border-b px-3 py-2"><span className={it.kind === "indirim" ? "text-emerald-600" : ""}>{it.description}</span><span className="text-right font-semibold">{money(it.amount)}</span></div>
          ))}
          <div className="grid grid-cols-[1fr_7rem] gap-3 px-3 py-1.5 text-muted-foreground"><span>Ara toplam</span><span className="text-right">{money(s.subtotal)}</span></div>
          <div className="grid grid-cols-[1fr_7rem] gap-3 px-3 py-1.5 text-muted-foreground"><span>KDV (%{Number(s.tax_rate)})</span><span className="text-right">{money(s.tax)}</span></div>
          <div className="grid grid-cols-[1fr_7rem] gap-3 border-t bg-muted/50 px-3 py-2"><span className="font-bold">Ödenecek toplam</span><span className="text-right font-extrabold text-primary">{money(s.total)}</span></div>
        </div>
        <div className="rounded-xl border p-4 text-sm">
          <p className="flex items-center gap-2 font-bold"><Landmark className="size-4 text-primary" /> Havale / EFT bilgileri</p>
          {hasBank ? (
            <dl className="mt-2 grid gap-1">
              {[["Banka", bank.bank_name], ["Hesap sahibi", bank.bank_holder], ["IBAN", bank.bank_iban], ["Açıklama", s.invoice_number]].filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr] gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="break-all font-semibold">{v}</dd></div>)}
            </dl>
          ) : <p className="mt-2 text-muted-foreground">Banka bilgileri henüz girilmedi. Lütfen destek talebi açın.</p>}
          {bank.bank_note && <p className="mt-2 text-muted-foreground">{bank.bank_note}</p>}
        </div>
        <p className="text-xs text-muted-foreground">Sipariş durumunu “Sipariş takibi” sayfasından takip kodu ve {s.email} adresiyle sorgulayabilirsiniz.</p>
      </div>
      <div className="no-print mt-6 flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => window.print()}><Printer className="size-4" /> Yazdır</Button>
        <a href="#/panel"><Button>Müşteri paneline git</Button></a>
        <a href="#/siparis-takip"><Button variant="outline">Sipariş takibi</Button></a>
      </div>
    </div>
  );
}

export function MyOrders({ onExpired }: { onExpired: () => void }) {
  const { data, error, loading, reload } = useLoad<any>("order-track", onExpired);
  const [open, setOpen] = useState<number | null>(null);
  const [rf, setRf] = useState<{ id: number; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [st, setSt] = useState("hepsi");
  const send = async (body: any, ok: string) => {
    setBusy(true);
    try { await api("my", "POST", body); toast.success(ok); setRf(null); reload(); }
    catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); }
    finally { setBusy(false); }
  };
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const list: any[] = data?.orders || [];
  if (list.length === 0) return <Empty title="Henüz siparişiniz yok" text="Bir hosting paketi sipariş ettiğinizde burada görünür." action={<a href="#/paketler"><Button>Paketlere göz at</Button></a>} />;
  const GROUPS: Record<string, string[]> = { beklemede: ["beklemede", "odeme_bekleniyor"], aktif: ["aktif", "kuruluyor"], iptal: ["iptal"], iade: ["iade"] };
  const term = q.trim().toLocaleLowerCase("tr");
  const shown = list.filter((o) => (st === "hepsi" || (GROUPS[st] || []).includes(o.status)) && (!term || String(o.product || "").toLocaleLowerCase("tr").includes(term) || String(o.domain || "").toLocaleLowerCase("tr").includes(term)));
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Paket adı veya alan adı ara" aria-label="Sipariş ara" className="pl-9" />
        </div>
        <select value={st} onChange={(e) => setSt(e.target.value)} aria-label="Durum filtresi" className="h-9 rounded-md border bg-card px-3 text-sm">
          <option value="hepsi">Tüm durumlar</option>
          <option value="beklemede">Beklemede</option>
          <option value="aktif">Aktif</option>
          <option value="iptal">İptal</option>
          <option value="iade">İade</option>
        </select>
      </div>
      {shown.length === 0 && <p className="rounded-2xl border bg-card p-8 text-center text-muted-foreground">Aramanıza uyan sipariş yok</p>}
      {shown.length > 0 && <div className="overflow-hidden rounded-2xl border bg-card">
        <div className="hidden grid-cols-[1.2fr_1.4fr_1.4fr_7rem_8.5rem] gap-3 border-b bg-muted px-5 py-3 text-xs font-bold uppercase text-muted-foreground md:grid"><span>Tarih</span><span>Paket</span><span>Alan adı</span><span className="text-right">Toplam</span><span>Durum</span></div>
        {shown.map((o) => (
          <div key={o.id} className="border-b last:border-0">
            <button onClick={() => setOpen(open === o.id ? null : o.id)} className="grid w-full gap-1 px-5 py-3 text-left text-sm hover:bg-muted/60 md:grid-cols-[1.2fr_1.4fr_1.4fr_7rem_8.5rem] md:items-center md:gap-3">
              <span className="text-muted-foreground">{fmtDate(o.created_at)}</span><span className="font-semibold">{o.product}</span><span>{o.domain}</span><span className="md:text-right">{money(o.total)}</span><OrderBadge status={o.status} />
            </button>
            {open === o.id && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid gap-5 border-t bg-muted/30 px-5 py-5 md:grid-cols-[1fr_1fr]">
                <dl className="grid content-start gap-2 text-sm">
                  {[["Takip kodu", o.tracking_code], ["Fatura no", o.invoice_number], ["Döngü", o.cycle === "yillik" ? "Yıllık" : "Aylık"], ["İndirim kodu", o.coupon_code || "—"], ["İletişim e-postası", o.contact_email || "—"]].map(([k, v]) => <div key={k} className="grid grid-cols-[8rem_1fr] gap-2"><dt className="text-muted-foreground">{k}</dt><dd className="break-all font-semibold">{v}</dd></div>)}
                </dl>
                <div className="grid content-start gap-4">
                  <Timeline steps={o.steps || []} />
                  {o.status === "odeme_bekleniyor" && o.invoice_status === "odenmedi" && (
                    <div className="rounded-xl border bg-card p-3 text-sm">
                      <p className="text-muted-foreground">Henüz ödeme yapmadıysanız siparişi iptal edebilirsiniz.</p>
                      <Button className="mt-2" size="sm" variant="outline" disabled={busy} onClick={() => { if (window.confirm("Sipariş iptal edilsin mi?")) send({ action: "cancel_order", order_id: o.id }, "Sipariş iptal edildi."); }}><XCircle className="size-4" /> Siparişi iptal et</Button>
                    </div>
                  )}
                  {o.invoice_status === "odendi" && (o.status === "aktif" || o.status === "kuruluyor") && (
                    <div className="rounded-xl border bg-card p-3 text-sm">
                      {rf?.id === o.id ? (
                        <div className="grid gap-2">
                          <Label>İade nedeniniz</Label>
                          <Input value={rf.text} maxLength={500} onChange={(e) => setRf({ id: o.id, text: e.target.value })} />
                          <p className="text-xs text-muted-foreground">Bu bir destek talebi açar; İade onaylanırsa ödeme ekibimiz tarafından ayrıca yapılır.</p>
                          <div className="flex gap-2"><Button size="sm" disabled={busy} onClick={() => send({ action: "refund_request", order_id: o.id, message: rf.text }, "İade talebiniz destek talebi olarak açıldı.")}>Talebi gönder</Button><Button size="sm" variant="outline" onClick={() => setRf(null)}>Vazgeç</Button></div>
                        </div>
                      ) : (
                        <>
                          <p className="text-muted-foreground">Ödemesi alınmış siparişler için iade talebi destek talebi olarak açılır.</p>
                          <Button className="mt-2" size="sm" variant="outline" onClick={() => setRf({ id: o.id, text: "" })}>İade talep et</Button>
                        </>
                      )}
                    </div>
                  )}
                  {Number(o.refunded_amount) > 0 && <p className="rounded-xl bg-fuchsia-500/10 p-3 text-sm">Bu sipariş için {money(o.refunded_amount)} iade kaydedildi.</p>}
                </div>
              </motion.div>
            )}
          </div>
        ))}
      </div>}
    </div>
  );
}

export default function OrderTrack() {
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [o, setO] = useState<any>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr(""); setO(null);
    try {
      const r = await api("order-track?tc=" + encodeURIComponent(code.trim()) + "&mail=" + encodeURIComponent(email.trim()));
      setO(r.order);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <>
      <section className="bg-gradient-to-br from-violet-100 via-background to-orange-50 py-14 dark:from-violet-950 dark:via-background dark:to-fuchsia-950">
        <div className="mx-auto max-w-3xl px-4 text-center">
          <PackageSearch className="mx-auto size-10 text-primary" />
          <h1 className="mt-3 text-4xl font-extrabold">Sipariş takibi</h1>
          <p className="mt-2 text-muted-foreground">Sipariş onayında verilen takip kodunu ve sipariş sırasında yazdığınız e-postayı girin.</p>
        </div>
      </section>
      <section className="mx-auto grid max-w-3xl gap-6 px-4 py-10">
        <form onSubmit={submit} className="grid gap-4 rounded-3xl border bg-card p-6 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div className="grid gap-2"><Label htmlFor="tc">Takip kodu</Label><Input id="tc" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="A1B2C3D4E5F60718" maxLength={32} required className="font-mono" /></div>
          <div className="grid gap-2"><Label htmlFor="te">E-posta</Label><Input id="te" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ornek@firma.com" required /></div>
          <Button type="submit" disabled={busy}><Search className="size-4" /> {busy ? "Aranıyor…" : "Sorgula"}</Button>
        </form>
        {err && <p className="rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">{err}</p>}
        {o && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="grid gap-6 rounded-3xl border bg-card p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><p className="text-xl font-extrabold">{o.product}</p><p className="text-sm text-muted-foreground">{o.domain} · {o.cycle === "yillik" ? "Yıllık" : "Aylık"} · {o.invoice_number}</p></div>
              <div className="text-right"><OrderBadge status={o.status} /><p className="mt-1 font-bold">{money(o.total)}</p></div>
            </div>
            <Timeline steps={o.steps || []} />
            <p className="text-xs text-muted-foreground">Sipariş tarihi: {fmtDate(o.created_at)}</p>
          </motion.div>
        )}
      </section>
    </>
  );
}
