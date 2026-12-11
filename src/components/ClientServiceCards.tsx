import { useState } from "react";
import { RefreshCw, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, fmtDate, money } from "./api";
import { toast } from "sonner";
import { useLoad, Loading, ErrorBox } from "./common";

function CopyBtn({ v }: { v: string }) {
  const go = async () => { try { await navigator.clipboard.writeText(v); toast.success("Kopyalandı."); } catch { toast.error("Kopyalanamadı, elle seçin."); } };
  return <Button size="sm" variant="ghost" aria-label={v + " kopyala"} onClick={go}><Copy className="size-4" /></Button>;
}

export function DnsCard({ s }: { s: any }) {
  if (!s.server_ip && !s.ns1 && !s.ns2) return <div className="rounded-2xl border bg-card p-6"><p className="font-bold">Ad sunucuları ve DNS</p><p className="mt-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">Hizmetinize henüz bir sunucu atanmadı. Hesap açıldığında ad sunucuları ve DNS kayıtları burada görünecek.</p></div>;
  const ip = s.server_ip as string;
  const mail = s.mail_host || (s.domain ? "mail." + s.domain : "");
  const ns: [string, string][] = [["NS1", s.ns1], ["NS2", s.ns2]].filter((x) => x[1]) as [string, string][];
  const recs: [string, string, string][] = [];
  if (ip) { recs.push(["A", "@", ip], ["A", "www", ip]); }
  if (mail) { recs.push(["MX", "@", "10 " + mail]); if (ip && !s.mail_host) recs.push(["A", "mail", ip]); }
  return (
    <div className="rounded-2xl border bg-card p-6">
      <p className="font-bold">Ad sunucuları ve DNS</p>
      <p className="mt-1 text-sm text-muted-foreground">Alan adı kaydı bizde yapılmaz. Bu bilgileri alan adınızı aldığınız kayıt firmasının panelinde girin: ya ad sunucularını değiştirin ya da DNS kayıtlarını ekleyin.</p>
      {ns.length > 0 && <div className="mt-4"><p className="text-xs font-bold uppercase text-muted-foreground">Ad sunucuları</p>{ns.map(([k, v]) => <div key={k} className="grid grid-cols-[3rem_1fr_auto] items-center gap-2 border-b py-1 text-sm last:border-0"><span className="text-muted-foreground">{k}</span><code className="font-bold">{v}</code><CopyBtn v={v} /></div>)}</div>}
      {ip && <div className="mt-4"><p className="text-xs font-bold uppercase text-muted-foreground">Sunucu IP</p><div className="grid grid-cols-[1fr_auto] items-center gap-2 py-1 text-sm"><code className="font-bold">{ip}</code><CopyBtn v={ip} /></div></div>}
      {recs.length > 0 && <div className="mt-4"><p className="text-xs font-bold uppercase text-muted-foreground">Örnek DNS kayıtları (ad sunucusu değiştirmiyorsanız)</p><div className="mt-1 overflow-x-auto"><div className="min-w-[320px]">{recs.map(([t, h, v], i) => <div key={i} className="grid grid-cols-[3rem_4rem_1fr_auto] items-center gap-2 border-b py-1 text-sm last:border-0"><span className="font-bold text-primary">{t}</span><code>{h}</code><code className="break-all">{v}</code><CopyBtn v={v.replace(/^10 /, "")} /></div>)}</div></div></div>}
    </div>
  );
}

function fmtMB(mb: number) { return mb >= 1024 ? (mb / 1024).toFixed(2) + " GB" : Math.round(mb) + " MB"; }

export function UsageCard({ s, onExpired }: { s: any; onExpired: () => void }) {
  const [u, setU] = useState<any>({ disk: s.disk_used_mb, bw: s.bandwidth_used_mb, at: s.usage_at });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const refresh = async () => {
    setBusy(true); setErr("");
    try { const r = await api("my", "POST", { action: "usage", service_id: s.id }); setU({ disk: r.disk_used_mb, bw: r.bandwidth_used_mb, at: r.usage_at }); toast.success("Kullanım güncellendi."); }
    catch (e: any) { if (e.status === 401) onExpired(); setErr(e.message); }
    finally { setBusy(false); }
  };
  const bar = (label: string, used: any, limitGb: any) => {
    const has = used != null && u.at;
    const lim = limitGb != null ? Number(limitGb) * 1024 : 0;
    const pct = has && lim > 0 ? Math.min(100, (Number(used) / lim) * 100) : 0;
    return (
      <div>
        <div className="flex justify-between text-sm"><span className="font-semibold">{label}</span><span className="text-muted-foreground">{has ? fmtMB(Number(used)) : "Bilgi yok"}{limitGb != null ? " / " + limitGb + " GB" : ""}</span></div>
        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-muted"><div className={"h-full rounded-full " + (pct > 90 ? "bg-rose-500" : pct > 70 ? "bg-amber-500" : "bg-primary")} style={{ width: pct + "%" }} /></div>
      </div>
    );
  };
  return (
    <div className="rounded-2xl border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">Kaynak kullanımı</p>
        {s.status === "aktif" && s.username && <Button size="sm" variant="outline" disabled={busy} onClick={refresh}><RefreshCw className={"size-4 " + (busy ? "animate-spin" : "")} /> {busy ? "Okunuyor…" : "Yenile"}</Button>}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{bar("Disk", u.disk, s.disk_gb)}{bar("Trafik", u.bw, s.bandwidth_gb)}</div>
      <p className="mt-3 text-xs text-muted-foreground">{u.at ? "Son güncelleme: " + new Date(u.at).toLocaleString("tr-TR") : "Kullanım henüz panelden okunmadı."}</p>
      {err && <p className="mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm">{err}{u.at ? " Son kayıtlı değer gösteriliyor." : ""}</p>}
    </div>
  );
}

export function PackageChange({ s, onExpired, onTicket }: { s: any; onExpired: () => void; onTicket: () => void }) {
  const { data, error, loading, reload } = useLoad<any>("products", onExpired);
  const [open, setOpen] = useState(false);
  const [pid, setPid] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const yearly = s.cycle === "yillik";
  const opts: any[] = (data?.products || []).filter((p: any) => p.panel === s.panel && String(p.id) !== String(s.product_id));
  const send = async () => {
    setBusy(true); setErr("");
    try { await api("tickets", "POST", { change_service_id: s.id, change_product_id: Number(pid), message: note }); setSent(true); setOpen(false); toast.success("Paket değişikliği talebiniz satış ekibine iletildi."); }
    catch (e: any) { if (e.status === 401) onExpired(); setErr(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div className="rounded-2xl border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">Paket değişikliği</p>
        {!open && !sent && <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Paket değişikliği iste</Button>}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Mevcut paketiniz: <b>{s.product_name}</b>. Talebiniz satış ekibine destek talebi olarak iletilir; onaylanınca paket panelde değiştirilir.</p>
      {sent && <p className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">Talebiniz alındı. Yanıtı Destek sekmesinden izleyebilirsiniz. <button className="font-semibold text-primary underline" onClick={onTicket}>Destek talepleri</button></p>}
      {open && (loading && !data ? <Loading /> : error ? <ErrorBox message={error} retry={reload} /> : opts.length === 0 ? (
        <p className="mt-3 rounded-xl bg-muted p-3 text-sm text-muted-foreground">Bu hizmetin paneline uygun, geçilebilecek başka bir paket şu an yok.</p>
      ) : (
        <div className="mt-4 grid gap-3">
          <div className="grid gap-2">
            {opts.map((p: any) => (
              <label key={p.id} className={"grid cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-3 rounded-xl border p-3 text-sm " + (pid === String(p.id) ? "border-primary bg-primary/5" : "")}>
                <input type="radio" name="pkg" checked={pid === String(p.id)} onChange={() => setPid(String(p.id))} />
                <span><b>{p.name}</b><span className="block text-xs text-muted-foreground">{p.disk_gb} GB disk · {Number(p.bandwidth_gb) ? p.bandwidth_gb + " GB trafik" : "sınırsız trafik"} · {p.sites} site</span></span>
                <span className="font-bold">{money(yearly ? p.price_yearly : p.price_monthly)}<span className="text-xs font-normal text-muted-foreground"> / {yearly ? "yıl" : "ay"}</span></span>
              </label>
            ))}
          </div>
          <textarea className="min-h-20 rounded-xl border bg-background p-3 text-sm" maxLength={500} placeholder="Not (isteğe bağlı)" value={note} onChange={(e) => setNote(e.target.value)} />
          {err && <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm">{err}</p>}
          <div className="flex gap-2"><Button disabled={busy || !pid} onClick={send}>{busy ? "Gönderiliyor…" : "Talebi gönder"}</Button><Button variant="outline" onClick={() => { setOpen(false); setErr(""); }}>Vazgeç</Button></div>
          <p className="text-xs text-muted-foreground">Gösterilen tutarlar bilgi içindir; yeni tutar onay sırasında sunucuda paketten hesaplanır.</p>
        </div>
      ))}
    </div>
  );
}

const CANCEL_ST: Record<string, [string, string]> = {
  bekliyor: ["İptal talebiniz inceleniyor", "border-amber-500/40 bg-amber-500/10"],
  onaylandi: ["İptal talebiniz onaylandı", "border-emerald-500/40 bg-emerald-500/10"],
  fesih_bekliyor: ["Dönem sonu geldi, hesabınız kapatılmak üzere", "border-emerald-500/40 bg-emerald-500/10"],
  reddedildi: ["İptal talebiniz reddedildi", "border-rose-500/40 bg-rose-500/10"],
  geri_cekildi: ["İptal talebini geri çektiniz", "bg-muted"],
  tamamlandi: ["Hizmet iptal edildi", "bg-muted"],
};

export function CancelCard({ s, reload, onExpired }: { s: any; reload: () => void; onExpired: () => void }) {
  const c = s.cancellation;
  const open = c && ["bekliyor", "onaylandi", "fesih_bekliyor"].includes(c.status);
  const [dlg, setDlg] = useState(false);
  const [type, setType] = useState("donem_sonu");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const call = async (body: any, ok: string) => {
    setBusy(true); setErr("");
    try { await api("my", "POST", { service_id: s.id, ...body }); toast.success(ok); setDlg(false); setReason(""); reload(); }
    catch (e: any) { if (e.status === 401) onExpired(); setErr(e.message); }
    finally { setBusy(false); }
  };
  const st = c ? CANCEL_ST[c.status] : null;
  return (
    <div className="rounded-2xl border bg-card p-6">
      <p className="font-bold">Hizmet iptali</p>
      {c && st && (
        <div className={"mt-3 rounded-xl border p-4 text-sm " + st[1]}>
          <p className="font-semibold">{st[0]}</p>
          <p className="mt-1 text-muted-foreground">{c.type === "hemen" ? "Hemen iptal" : "Dönem sonunda iptal"} · {fmtDate(c.created_at)}{c.type === "donem_sonu" && open ? " · hizmet " + fmtDate(s.next_due) + " tarihine kadar açık kalır, yenileme faturası kesilmez" : ""}</p>
          {c.reason && <p className="mt-1 text-muted-foreground">Nedeniniz: {c.reason}</p>}
          {c.status === "reddedildi" && c.admin_note && <p className="mt-1">Yönetici notu: {c.admin_note}</p>}
          {c.status === "bekliyor" && <Button size="sm" variant="outline" className="mt-3" disabled={busy} onClick={() => call({ action: "withdraw_cancel" }, "Talep geri çekildi.")}>Talebi geri çek</Button>}
        </div>
      )}
      {err && !dlg && <p className="mt-2 text-sm font-semibold text-rose-600">{err}</p>}
      {!open && (s.status === "aktif" || s.status === "askida") && (
        <div className="mt-3"><p className="text-sm text-muted-foreground">Hizmetinizi sonlandırmak için iptal talebi açın. Talep yönetici onayından sonra işlenir; iptalde hesabınız ve içindeki veriler silinir.</p><Button variant="outline" className="mt-3" onClick={() => { setDlg(true); setErr(""); }}>İptal talebi</Button></div>
      )}
      <Dialog open={dlg} onOpenChange={setDlg}>
        <DialogContent>
          <DialogHeader><DialogTitle>{s.domain} için iptal talebi</DialogTitle></DialogHeader>
          <div className="grid gap-2">
            {([["donem_sonu", "Dönem sonunda", "Hizmet vade tarihine (" + fmtDate(s.next_due) + ") kadar açık kalır, yenileme faturası kesilmez."], ["hemen", "Hemen", "Onaylanınca hesap panelde silinir; kalan süre için iade yapılmaz."]] as string[][]).map(([k, l, d]) => (
              <label key={k} className={"flex cursor-pointer gap-3 rounded-xl border p-3 text-sm " + (type === k ? "border-primary bg-primary/5" : "")}>
                <input type="radio" name="ctype" checked={type === k} onChange={() => setType(k)} className="mt-1" />
                <span><span className="font-semibold">{l}</span><span className="block text-muted-foreground">{d}</span></span>
              </label>
            ))}
            <Textarea placeholder="İptal nedeninizi ve varsa açıklamanızı yazın" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={4} />
            {err && <p className="text-sm font-semibold text-rose-600">{err}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="destructive" disabled={busy} onClick={() => call({ action: "cancel_service", type, reason }, "İptal talebiniz alındı.")}>{busy ? "Gönderiliyor…" : "Talebi gönder"}</Button>
            <Button variant="outline" onClick={() => setDlg(false)}>Vazgeç</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
