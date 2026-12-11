import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, Check, ChevronLeft, HardDrive, Globe, Mail, Gauge, Sparkles, Server, Zap, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, money } from "./api";
import { OrderConfirm } from "./Orders";
import { useLoad, Loading, ErrorBox, Empty, PanelBadge, SectionHead } from "./common";

const CATS: [string, string][] = [["all", "Tümü"], ["cpanel", "cPanel"], ["plesk", "Plesk"], ["wordpress", "WordPress"], ["nodejs", "Node.js"], ["reseller", "Reseller"], ["directadmin", "DirectAdmin"]];

function extras(p: any) {
  const x: { icon: any; label: string; value: string }[] = [];
  if (p.category === "nodejs" && p.node_version) x.push({ icon: Server, label: "Çalışma ortamı (bilgi amaçlı)", value: p.node_version });
  if (p.category === "wordpress" && p.wp_cache) x.push({ icon: Zap, label: "Önbellek (bilgi amaçlı)", value: p.wp_cache });
  if (p.category === "reseller" && Number(p.reseller_accounts)) x.push({ icon: Users, label: "Hesap sınırı", value: p.reseller_accounts + " hesap" });
  return x;
}

const INFO_NOTE = "Bilgi amaçlı, kurulum müşteri panelinden yapılır.";
export function infoNote(p: any) {
  return (p.category === "nodejs" && p.node_version) || (p.category === "wordpress" && p.wp_cache) ? INFO_NOTE : "";
}

export function specs(p: any) {
  return [
    { icon: HardDrive, label: "NVMe disk", value: p.disk_gb + " GB" },
    { icon: Gauge, label: "Aylık trafik", value: Number(p.bandwidth_gb) ? p.bandwidth_gb + " GB" : "Sınırsız" },
    { icon: Globe, label: "Web sitesi", value: String(p.sites) },
    { icon: Mail, label: "E-posta hesabı", value: String(p.emails) },
    ...extras(p),
  ];
}

export function Thumb({ p, className }: { p: any; className: string }) {
  const [bad, setBad] = useState(false);
  if (p.image_url && !bad) return <img src={p.image_url} alt={p.name + " görseli"} loading="lazy" onError={() => setBad(true)} className={className + " object-cover"} />;
  return <div className={className + " grid place-items-center bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15 text-primary"}><Server className="size-10" aria-hidden /></div>;
}

export function CycleSwitch({ cycle, setCycle }: { cycle: string; setCycle: (c: string) => void }) {
  return (
    <div className="inline-flex rounded-xl border bg-card p-1" role="group" aria-label="Ödeme döngüsü">
      {[["aylik", "Aylık"], ["yillik", "Yıllık"]].map(([v, l]) => (
        <button key={v} onClick={() => setCycle(v)} className={"rounded-lg px-4 py-2 text-sm font-bold transition-colors " + (cycle === v ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{l}</button>
      ))}
    </div>
  );
}

export function Detail({ p, user, back, initialCycle, embedded = false }: { p: any; user: any; back: () => void; initialCycle: string; embedded?: boolean }) {
  const [billType, setBillType] = useState("bireysel");
  const [billName, setBillName] = useState(user?.name || "");
  const [billOffice, setBillOffice] = useState("");
  const [billNo, setBillNo] = useState("");
  const [billAddr, setBillAddr] = useState("");
  const [fe, setFe] = useState<Record<string, string>>({});
  const [cycle, setCycle] = useState(initialCycle);
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [done, setDone] = useState<any>(null);
  const [addons, setAddons] = useState<any[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState("");
  const [quote, setQuote] = useState<any>(null);
  const [codeErr, setCodeErr] = useState("");
  const [checking, setChecking] = useState(false);
  useEffect(() => { api("order").then((r: any) => setAddons(r?.addons || [])).catch(() => {}); }, []);
  const preview = async (cd: string, pk: number[], cy: string) => {
    if (!user) return;
    try {
      const r = await api("order", "POST", { product_id: p.id, domain: domain || "ornekfirma.com", cycle: cy, addons: pk, coupon: cd, preview: true });
      setQuote(r.quote); setCodeErr(""); return "";
    } catch (err: any) { setCodeErr(err.message); setQuote(null); return err.message as string; }
  };
  useEffect(() => { if (user) preview(applied, picked, cycle); /* eslint-disable-next-line */ }, [picked, cycle, applied]);
  const applyCode = async () => {
    if (!code.trim()) { setApplied(""); setCodeErr(""); return; }
    setChecking(true);
    const em = await preview(code.trim(), picked, cycle);
    setChecking(false);
    if (em === "") { setApplied(code.trim().toUpperCase()); toast.success("İndirim kodu uygulandı."); } else { setApplied(""); await preview("", picked, cycle); setCodeErr(em || "İndirim kodu geçersiz."); }
  };
  const togglePick = (id: number) => setPicked((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));
  const order = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (billName.trim().length < 3) er.name = "Ad veya unvan en az 3 karakter olmalı.";
    if (billType === "kurumsal" && billOffice.trim().length < 2) er.office = "Vergi dairesini yazın.";
    const digits = billNo.replace(/\s/g, "");
    if (!/^\d+$/.test(digits) || digits.length !== (billType === "kurumsal" ? 10 : 11)) er.no = billType === "kurumsal" ? "Vergi numarası 10 haneli olmalı." : "T.C. kimlik numarası 11 haneli olmalı.";
    if (billAddr.trim().length < 10) er.addr = "Fatura adresini yazın (en az 10 karakter).";
    setFe(er);
    if (Object.keys(er).length) { toast.error("Fatura bilgilerindeki hataları düzeltin."); return; }
    setBusy(true);
    try {
      const r = await api("order", "POST", { product_id: p.id, domain, cycle, addons: picked, coupon: applied, contact_email: email.trim(), bill_type: billType, bill_name: billName.trim(), bill_tax_office: billOffice.trim(), bill_tax_no: billNo.trim(), bill_address: billAddr.trim() });
      toast.success("Siparişiniz alındı.");
      setDone(r);
      window.scrollTo(0, 0);
    } catch (err: any) {
      toast.error(err.status === 401 ? "Sipariş için müşteri girişi yapın." : err.message);
    } finally { setBusy(false); }
  };
  if (done) return <OrderConfirm r={done} />;
  const price = cycle === "yillik" ? p.price_yearly : p.price_monthly;
  return (
    <div className={embedded ? "" : "mx-auto max-w-6xl px-4 py-12"}>
      <button onClick={back} className="mb-6 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary"><ChevronLeft className="size-4" /> Tüm paketler</button>
      <div className="grid gap-8 md:grid-cols-[1.4fr_1fr]">
        <div className="rounded-3xl border bg-card p-8">
          <Thumb p={p} className="mb-6 aspect-[3/2] w-full rounded-2xl" />
          <PanelBadge panel={p.panel} />
          <h1 className="mt-3 text-3xl font-extrabold">{p.name}</h1>
          <p className="mt-3 text-muted-foreground">{p.description}</p>
          <div className="mt-8 grid grid-cols-2 gap-4">
            {specs(p).map((s) => (
              <div key={s.label} className="rounded-2xl bg-muted p-4">
                <s.icon className="size-5 text-primary" />
                <p className="mt-2 text-2xl font-extrabold">{s.value}</p>
                <p className="text-sm text-muted-foreground">{s.label}</p>
              </div>
            ))}
          </div>
          {infoNote(p) && <p className="mt-4 rounded-xl bg-amber-500/15 p-3 text-sm font-medium text-amber-800 dark:text-amber-300">{p.category === "nodejs" ? "Çalışma ortamı" : "Önbellek"}: {INFO_NOTE}</p>}
          <ul className="mt-8 grid gap-2 text-sm sm:grid-cols-2">
            {["Ücretsiz Let's Encrypt SSL", "Günlük yedek", "PHP sürüm seçimi", "Kontrol paneli erişimi", "Destek talebi sistemi", "Askıya alma öncesi hatırlatma"].map((x) => (
              <li key={x} className="flex gap-2"><Check className="size-4 text-emerald-500" />{x}</li>
            ))}
          </ul>
        </div>
        <form onSubmit={order} className="h-fit rounded-3xl border bg-card p-8">
          <p className="font-bold">Sipariş ver</p>
          <div className="mt-4"><CycleSwitch cycle={cycle} setCycle={setCycle} /></div>
          <p className="mt-5 text-4xl font-extrabold">{money(price)}<span className="text-base font-medium text-muted-foreground"> / {cycle === "yillik" ? "yıl" : "ay"}</span></p>
          <div className="mt-5 grid gap-2">
            <Label htmlFor="domain">Hosting açılacak alan adı</Label>
            <Input id="domain" placeholder="ornekfirma.com" value={domain} onChange={(e) => setDomain(e.target.value)} required />
            <p className="text-xs text-muted-foreground">Alan adı tescili yapılmaz; mevcut alan adınızın DNS kayıtlarını sunucuya yönlendirirsiniz.</p>
          </div>
          {user && (
            <div className="mt-5 grid gap-2">
              <Label htmlFor="oemail">E-posta (sipariş takibi için)</Label>
              <Input id="oemail" type="email" placeholder="ornek@firma.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
          )}
          {user && (
            <fieldset className="mt-5 grid gap-3">
              <legend className="mb-1 text-sm font-semibold">Fatura bilgileri</legend>
              <div className="inline-flex w-fit rounded-xl border bg-muted p-1" role="group" aria-label="Fatura türü">
                {[["bireysel", "Bireysel"], ["kurumsal", "Kurumsal"]].map(([v, l]) => <button type="button" key={v} aria-pressed={billType === v} onClick={() => { setBillType(v); setFe({}); }} className={"min-h-9 rounded-lg px-4 text-sm font-bold " + (billType === v ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{l}</button>)}
              </div>
              <div className="grid gap-1"><Label htmlFor="bname">{billType === "kurumsal" ? "Firma unvanı" : "Ad soyad"}</Label><Input id="bname" value={billName} onChange={(e) => setBillName(e.target.value)} maxLength={120} aria-invalid={!!fe.name} />{fe.name && <p className="text-xs text-rose-600" role="alert">{fe.name}</p>}</div>
              {billType === "kurumsal" && <div className="grid gap-1"><Label htmlFor="boffice">Vergi dairesi</Label><Input id="boffice" value={billOffice} onChange={(e) => setBillOffice(e.target.value)} maxLength={80} aria-invalid={!!fe.office} />{fe.office && <p className="text-xs text-rose-600" role="alert">{fe.office}</p>}</div>}
              <div className="grid gap-1"><Label htmlFor="bno">{billType === "kurumsal" ? "Vergi numarası (10 hane)" : "T.C. kimlik no (11 hane)"}</Label><Input id="bno" inputMode="numeric" value={billNo} onChange={(e) => setBillNo(e.target.value)} maxLength={11} aria-invalid={!!fe.no} />{fe.no && <p className="text-xs text-rose-600" role="alert">{fe.no}</p>}</div>
              <div className="grid gap-1"><Label htmlFor="baddr">Fatura adresi</Label><Input id="baddr" value={billAddr} onChange={(e) => setBillAddr(e.target.value)} maxLength={300} aria-invalid={!!fe.addr} />{fe.addr && <p className="text-xs text-rose-600" role="alert">{fe.addr}</p>}</div>
              <p className="text-xs text-muted-foreground">Bu bilgiler faturanıza yazılır.</p>
            </fieldset>
          )}
          {addons.length > 0 && (
            <fieldset className="mt-5 grid gap-2">
              <legend className="mb-1 text-sm font-semibold">Eklentiler</legend>
              {addons.map((a) => (
                <label key={a.id} className="flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                  <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={picked.includes(a.id)} onChange={() => togglePick(a.id)} />
                  <span className="flex-1"><b>{a.name}</b><br /><span className="text-xs text-muted-foreground">{a.description}</span></span>
                  <span className="whitespace-nowrap font-semibold">+{money(cycle === "yillik" ? a.price_yearly : a.price_monthly)}</span>
                </label>
              ))}
            </fieldset>
          )}
          {user && (
            <div className="mt-5 grid gap-2">
              <Label htmlFor="coupon">İndirim kodu</Label>
              <div className="flex gap-2">
                <Input id="coupon" placeholder="Kodunuz" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                <Button type="button" variant="outline" onClick={applyCode} disabled={checking}>{checking ? "…" : "Uygula"}</Button>
              </div>
              {codeErr && <p className="text-xs font-medium text-rose-600">{codeErr}</p>}
              {applied && !codeErr && <p className="text-xs font-medium text-emerald-600">“{applied}” uygulandı.</p>}
            </div>
          )}
          {user && quote && (
            <div className="mt-5 overflow-hidden rounded-xl border text-sm">
              {quote.items.map((it: any, i: number) => (
                <div key={i} className="grid grid-cols-[1fr_6rem] gap-3 border-b px-3 py-2"><span className={it.kind === "indirim" ? "text-emerald-600" : ""}>{it.description}</span><span className="text-right font-semibold">{money(it.amount)}</span></div>
              ))}
              <div className="grid grid-cols-[1fr_6rem] gap-3 px-3 py-1.5 text-muted-foreground"><span>KDV (%{Number(quote.tax_rate)})</span><span className="text-right">{money(quote.tax)}</span></div>
              <div className="grid grid-cols-[1fr_6rem] gap-3 border-t bg-muted/50 px-3 py-2"><span className="font-bold">Ödenecek toplam</span><span className="text-right font-extrabold text-primary">{money(quote.total)}</span></div>
            </div>
          )}
          {user ? (
            <Button type="submit" className="mt-6 w-full" size="lg" disabled={busy}>{busy ? "Gönderiliyor…" : "Siparişi tamamla"}</Button>
          ) : (
            <a href="#/giris" className="mt-6 block"><Button type="button" className="w-full" size="lg">Sipariş için giriş yapın</Button></a>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Tutar sunucuda paketten hesaplanır. Ödeme havale/EFT ile yapılır, onaydan sonra hesabınız açılır.</p>
        </form>
      </div>
    </div>
  );
}

export default function Packages({ user }: { user: any }) {
  const { data, error, loading, reload } = useLoad<any>("products");
  const [cycle, setCycle] = useState("aylik");
  const [sel, setSel] = useState<any>(null);
  const [cat, setCat] = useState("all");
  const all: any[] = data?.products || [];
  const list: any[] = cat === "all" ? all : all.filter((p) => p.category === cat);
  const cats = CATS.filter(([k]) => k === "all" || all.some((p) => p.category === k));

  if (sel) return <Detail p={sel} user={user} back={() => setSel(null)} initialCycle={cycle} />;

  return (
    <>
      <section className="bg-gradient-to-br from-violet-100 via-background to-sky-50 py-16 dark:from-violet-950 dark:via-background dark:to-sky-950">
        <div className="mx-auto max-w-6xl px-4 text-center">
          <p className="text-sm font-bold uppercase tracking-wider text-primary">Paketler</p>
          <h1 className="mt-2 text-4xl font-extrabold md:text-5xl">İhtiyacınıza göre hosting</h1>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">Yıllık ödemede iki ay bizden. Tüm paketler NVMe disk ve ücretsiz SSL içerir.</p>
          <div className="mt-6"><CycleSwitch cycle={cycle} setCycle={setCycle} /></div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        {all.length > 0 && (
          <div className="mb-8 flex flex-wrap gap-2" role="tablist" aria-label="Paket kategorisi">
            {cats.map(([k, l]) => (
              <button key={k} role="tab" aria-selected={cat === k} onClick={() => setCat(k)} className={"rounded-full border px-4 py-2 text-sm font-bold transition-colors " + (cat === k ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}>{l}{k !== "all" && <span className="ml-1.5 opacity-70">{all.filter((p) => p.category === k).length}</span>}</button>
            ))}
          </div>
        )}
        {loading ? <Loading /> : error ? <ErrorBox message={error} retry={reload} /> : list.length === 0 ? (
          <Empty title="Bu kategoride paket yok" text="Satışa açık bir hosting paketi bulunmuyor. Kısa süre sonra tekrar bakın." />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {list.map((p, i) => (
              <motion.div key={p.id + cat} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className={"relative flex flex-col rounded-3xl border bg-card p-7 " + (p.featured ? "border-primary ring-2 ring-primary/30" : "")}>
                <Thumb p={p} className="mb-5 aspect-[3/2] w-full rounded-2xl" />
                {p.featured && <span className="absolute -top-3 left-7 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-fuchsia-500 to-orange-400 px-3 py-1 text-xs font-bold text-white"><Sparkles className="size-3" /> En çok tercih edilen</span>}
                <div className="flex flex-wrap items-center gap-2"><PanelBadge panel={p.panel} />{p.sale_closed && <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">Satışa kapalı</span>}{!p.sale_closed && p.capacity_total != null && (p.full ? <span className="rounded-full bg-rose-500/15 px-2.5 py-0.5 text-xs font-bold text-rose-600 dark:text-rose-300">Kapasite doldu</span> : <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">Doluluk {p.capacity_used}/{p.capacity_total}</span>)}</div>
                <h2 className="mt-3 text-xl font-extrabold">{p.name}</h2>
                <p className="mt-1 line-clamp-2 min-h-10 text-sm text-muted-foreground">{p.description}</p>
                <p className="mt-5 text-3xl font-extrabold">{money(cycle === "yillik" ? p.price_yearly : p.price_monthly)}<span className="text-sm font-medium text-muted-foreground"> / {cycle === "yillik" ? "yıl" : "ay"}</span></p>
                {infoNote(p) && <p className="mt-4 text-xs text-muted-foreground">{INFO_NOTE}</p>}
                <ul className="mb-6 mt-5 grid gap-2 text-sm">
                  {specs(p).map((s) => <li key={s.label} className="flex items-center gap-2"><s.icon className="size-4 text-primary" /><span className="font-semibold">{s.value}</span> <span className="text-muted-foreground">{s.label}</span></li>)}
                </ul>
                <Button className="mt-auto w-full" variant={p.featured ? "default" : "outline"} disabled={!!p.full || !!p.sale_closed} onClick={() => setSel(p)} style={{ marginTop: "auto" }}>{p.sale_closed ? "Satışa kapalı" : p.full ? "Kapasite doldu" : <>İncele ve sipariş ver <ArrowRight className="size-4" /></>}</Button>
              </motion.div>
            ))}
          </div>
        )}
      </section>

      {list.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-20">
          <SectionHead eyebrow="Karşılaştırma" title="Paketler yan yana" />
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <div className="min-w-[720px]">
              <div className="grid grid-cols-[1.6fr_1fr_0.8fr_0.8fr_0.7fr_0.7fr_1fr] gap-3 border-b bg-muted px-5 py-3 text-xs font-bold uppercase text-muted-foreground">
                <span>Paket</span><span>Panel</span><span className="text-right">Disk</span><span className="text-right">Trafik</span><span className="text-right">Site</span><span className="text-right">E-posta</span><span className="text-right">Aylık</span>
              </div>
              {list.map((p) => (
                <div key={p.id} className="grid grid-cols-[1.6fr_1fr_0.8fr_0.8fr_0.7fr_0.7fr_1fr] items-center gap-3 border-b px-5 py-3 text-sm last:border-0">
                  <span className="font-semibold">{p.name}</span><PanelBadge panel={p.panel} />
                  <span className="text-right">{p.disk_gb} GB</span><span className="text-right">{Number(p.bandwidth_gb) ? p.bandwidth_gb + " GB" : "Sınırsız"}</span>
                  <span className="text-right">{p.sites}</span><span className="text-right">{p.emails}</span><span className="text-right font-bold">{money(p.price_monthly)}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
