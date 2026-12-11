import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "./api";
import { useLoad } from "./common";
import { call, Opt, PanelOpt, type P } from "./AdminShared";

export const CAT_ITEMS: [string, string][] = [["cpanel", "cPanel"], ["plesk", "Plesk"], ["directadmin", "DirectAdmin"], ["wordpress", "WordPress"], ["nodejs", "Node.js"], ["reseller", "Reseller"]];
const EMPTY_P = { name: "", panel: "cpanel", category: "cpanel", panel_plan: "", node_version: "", wp_cache: "", reseller_accounts: "", description: "", image_url: "", disk_gb: "10", bandwidth_gb: "100", sites: "1", emails: "10", price_monthly: "", price_yearly: "", featured: false, active: true };

// Paket ekleme/düzenleme penceresi; "Panel paketiyle eşleştir" kutusu burada.
export default function ProductForm({ edit, onClose, onSaved, onExpired }: P & { edit: any; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<any>(EMPTY_P);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [plans, setPlans] = useState<string[] | null>(null);
  const [pulling, setPulling] = useState(false);
  const panels = useLoad<any>("panels", onExpired);
  useEffect(() => {
    setPlans(null); setErrs({});
    setF(edit?.id ? { ...EMPTY_P, ...Object.fromEntries(Object.entries(edit).map(([k, v]) => [k, v ?? ""])) } : EMPTY_P);
  }, [edit]);
  const conns: any[] = (panels.data?.panels || []).filter((c: any) => c.kind === f.panel);

  const save = async () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = "Paket adı en az 2 karakter olmalı.";
    if (!(Number(f.price_monthly) >= 0) || f.price_monthly === "") e.price_monthly = "Aylık fiyatı yazın.";
    if (!(Number(f.price_yearly) >= 0) || f.price_yearly === "") e.price_yearly = "Yıllık fiyatı yazın.";
    setErrs(e);
    if (Object.keys(e).length) return;
    const body = { ...f, disk_gb: Number(f.disk_gb), bandwidth_gb: Number(f.bandwidth_gb), sites: Number(f.sites), emails: Number(f.emails), reseller_accounts: Number(f.reseller_accounts) || 0, price_monthly: Number(f.price_monthly), price_yearly: Number(f.price_yearly) };
    const r = edit?.id ? await call(onExpired, "products?id=" + edit.id, "PUT", body, "Paket güncellendi.") : await call(onExpired, "products", "POST", body, "Paket eklendi.");
    if (r) { onClose(); onSaved(); }
  };

  const pull = async (pid: any) => {
    setPulling(true);
    try {
      const r: any = await api("panels?packages=1&id=" + pid);
      const x = r?.result ?? r;
      if (x?.ok === false) { toast.error(x.message || "Paketler alınamadı."); return; }
      const raw: any[] = Array.isArray(x) ? x : Array.isArray(x?.packages) ? x.packages : Array.isArray(x?.items) ? x.items : Array.isArray(x?.plans) ? x.plans : [];
      const names = raw.map((v) => (typeof v === "string" ? v : v?.name || v?.plan || v?.package || "")).filter(Boolean);
      setPlans(names);
      if (!names.length) toast.error("Panelde tanımlı paket bulunamadı.");
    } catch (er: any) {
      if (er?.status === 401) onExpired(); else toast.error(er?.message || "Paketler alınamadı.");
    } finally { setPulling(false); }
  };

  const num = (k: string, l: string) => (
    <div className="grid gap-2"><Label htmlFor={"pf-" + k}>{l}</Label><Input id={"pf-" + k} type="number" min="0" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={!!errs[k]} />{errs[k] && <p role="alert" className="text-xs font-semibold text-rose-600">{errs[k]}</p>}</div>
  );

  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{edit?.id ? "Paketi düzenle" : "Yeni paket"}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2"><Label htmlFor="pf-name">Ad</Label><Input id="pf-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={!!errs.name} />{errs.name && <p role="alert" className="text-xs font-semibold text-rose-600">{errs.name}</p>}</div>
            <div className="grid gap-2"><Label>Panel</Label><PanelOpt value={f.panel} onChange={(v) => setF({ ...f, panel: v })} /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2"><Label>Kategori</Label><Opt value={f.category} onChange={(v) => setF({ ...f, category: v })} items={CAT_ITEMS} /></div>
            <div className="grid gap-2"><Label htmlFor="pf-plan">Panel plan adı</Label><Input id="pf-plan" placeholder="Panelde tanımlı paket adı" value={f.panel_plan} onChange={(e) => setF({ ...f, panel_plan: e.target.value })} /></div>
            {f.category === "nodejs" && <div className="grid gap-2"><Label htmlFor="pf-node">Node.js sürümü</Label><Input id="pf-node" value={f.node_version} onChange={(e) => setF({ ...f, node_version: e.target.value })} /><p className="text-xs text-muted-foreground">Bilgi amaçlı, kurulum müşteri panelinden yapılır. Hesap açılırken panele gönderilmez.</p></div>}
            {f.category === "wordpress" && <div className="grid gap-2"><Label htmlFor="pf-wp">WP önbellek</Label><Input id="pf-wp" value={f.wp_cache} onChange={(e) => setF({ ...f, wp_cache: e.target.value })} /><p className="text-xs text-muted-foreground">Bilgi amaçlı, kurulum müşteri panelinden yapılır. Hesap açılırken panele gönderilmez.</p></div>}
            {f.category === "reseller" && num("reseller_accounts", "Hesap sınırı")}
          </div>
          <div className="grid gap-2 rounded-xl border bg-muted/40 p-3">
            <p className="text-sm font-semibold">Panel paketiyle eşleştir</p>
            <p className="text-xs text-muted-foreground">Hesap açılırken panele bu paket adı gönderilir; panelde birebir aynı adla tanımlı olmalı. Boş kalırsa paketin buradaki adı gönderilir ve panel çoğu zaman “böyle bir paket yok” der.</p>
            {panels.loading && !panels.data ? <p className="text-xs text-muted-foreground">Panel bağlantıları yükleniyor…</p> : conns.length === 0 ? <p className="text-xs text-amber-700 dark:text-amber-300">Bu panel türünde kayıtlı bağlantı yok. Paket adını elle yazın veya önce Panel bağlantıları bölümünden ekleyin.</p> : (
              <div className="flex flex-wrap gap-2">{conns.map((c: any) => <Button key={c.id} type="button" size="sm" variant="outline" disabled={pulling} onClick={() => pull(c.id)}>{pulling ? "Çekiliyor…" : c.name + " paketlerini getir"}</Button>)}</div>
            )}
            {plans && plans.length > 0 && <div className="flex flex-wrap gap-2">{plans.map((n) => <button key={n} type="button" onClick={() => setF({ ...f, panel_plan: n })} className={"min-h-8 rounded-full border px-3 py-1 text-xs font-semibold transition-colors " + (f.panel_plan === n ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}>{n}</button>)}</div>}
          </div>
          <div className="grid gap-2"><Label htmlFor="pf-desc">Açıklama</Label><Textarea id="pf-desc" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
          <div className="grid gap-2"><Label htmlFor="pf-img">Görsel adresi</Label><Input id="pf-img" placeholder="https://…" value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} />{f.image_url ? <img src={f.image_url} alt="Önizleme" className="aspect-[3/2] w-full rounded-xl border object-cover" /> : <div className="grid aspect-[3/2] w-full place-items-center rounded-xl border border-dashed text-xs text-muted-foreground">Görsel yok</div>}</div>
          <div className="grid gap-3 sm:grid-cols-2">{num("disk_gb", "Disk (GB)")}{num("bandwidth_gb", "Trafik (GB, 0 = sınırsız)")}{num("sites", "Site sayısı")}{num("emails", "E-posta sayısı")}{num("price_monthly", "Aylık fiyat (₺)")}{num("price_yearly", "Yıllık fiyat (₺)")}</div>
          <label className="flex items-center justify-between rounded-xl border p-3 text-sm">Öne çıkan paket<Switch checked={!!f.featured} onCheckedChange={(v) => setF({ ...f, featured: v })} /></label>
          <label className="flex items-center justify-between rounded-xl border p-3 text-sm">Satışta<Switch checked={!!f.active} onCheckedChange={(v) => setF({ ...f, active: v })} /></label>
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Vazgeç</Button><Button onClick={save}>Kaydet</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
