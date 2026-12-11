import { useState } from "react";
import { Pencil, Plus, TicketPercent, PackagePlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, fmtDate, money } from "./api";
import { useLoad } from "./common";
import DataTable from "./panel/DataTable";

const EMPTY_C = { code: "", kind: "yuzde", value: "10", valid_from: "", valid_until: "", max_uses: "0", active: true };
const EMPTY_A = { name: "", description: "", price_monthly: "", price_yearly: "", active: true };

function Badge({ on }: { on: boolean }) {
  return <span className={"inline-flex w-fit rounded-full px-2.5 py-0.5 text-xs font-bold " + (on ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-muted text-muted-foreground")}>{on ? "Aktif" : "Pasif"}</span>;
}

export default function Offers({ onExpired }: { onExpired: () => void }) {
  const cs = useLoad<any>("admin-billing?res=coupons");
  const as = useLoad<any>("admin-billing?res=addons");
  const [cf, setCf] = useState<any>(null);
  const [af, setAf] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const send = async (res: string, f: any, body: any, reload: () => void, close: () => void) => {
    setBusy(true);
    try {
      await api("admin-billing?res=" + res + (f.id ? "&id=" + f.id : ""), f.id ? "PUT" : "POST", body);
      toast.success("Kaydedildi."); reload(); close();
    } catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); }
    finally { setBusy(false); }
  };
  const toggle = async (res: string, row: any, reload: () => void) => {
    try { await api("admin-billing?res=" + res + "&id=" + row.id, "PUT", { active: !row.active }); toast.success(row.active ? "Pasifleştirildi." : "Aktifleştirildi."); reload(); }
    catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); }
  };
  const saveC = () => send("coupons", cf, { code: cf.code, kind: cf.kind, value: Number(cf.value), valid_from: cf.valid_from, valid_until: cf.valid_until, max_uses: Number(cf.max_uses) || 0, active: cf.active }, cs.reload, () => setCf(null));
  const saveA = () => send("addons", af, { name: af.name, description: af.description, price_monthly: Number(af.price_monthly), price_yearly: Number(af.price_yearly), active: af.active }, as.reload, () => setAf(null));
  const d = (v: any) => (v ? String(v).slice(0, 10) : "");

  const coupons: any[] = cs.data?.rows || [];
  const addons: any[] = as.data?.rows || [];

  return (
    <div className="grid gap-10">
      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-bold"><TicketPercent className="size-5 text-fuchsia-500" /> İndirim kodları</h2>
          <Button size="sm" onClick={() => setCf({ ...EMPTY_C })}><Plus className="size-4" /> Kod ekle</Button>
        </div>
        <DataTable
          param="k"
          rows={cs.data ? coupons : null}
          loading={cs.loading}
          error={cs.error}
          retry={cs.reload}
          rowKey={(c: any) => c.id}
          searchText={(c: any) => c.code}
          searchPlaceholder="Kod ara"
          pageSize={8}
          empty={{ title: "Henüz indirim kodu yok", text: "İlk kodunuzu ekleyin.", action: <Button onClick={() => setCf({ ...EMPTY_C })}>Kod ekle</Button> }}
          columns={[
            { key: "c", header: "Kod", cell: (c: any) => <code className="font-bold">{c.code}</code> },
            { key: "i", header: "İndirim", cell: (c: any) => (c.kind === "yuzde" ? "%" + Number(c.value) : money(c.value)) },
            { key: "g", header: "Geçerlilik", hideOnMobile: true, cell: (c: any) => <span className="text-muted-foreground">{c.valid_from || c.valid_until ? (c.valid_from ? fmtDate(c.valid_from) : "…") + " – " + (c.valid_until ? fmtDate(c.valid_until) : "…") : "Süresiz"}</span> },
            { key: "u", header: "Kullanım", align: "right", hideOnMobile: true, cell: (c: any) => Number(c.used_count) + (Number(c.max_uses) > 0 ? " / " + Number(c.max_uses) : " / ∞") },
            { key: "s", header: "Durum", cell: (c: any) => <button className="min-h-8" onClick={() => toggle("coupons", c, cs.reload)} title="Durumu değiştir"><Badge on={c.active} /></button> },
            { key: "a", header: "", align: "right", cell: (c: any) => <Button size="sm" variant="ghost" aria-label={c.code + " kodunu düzenle"} onClick={() => setCf({ ...c, value: String(c.value), valid_from: d(c.valid_from), valid_until: d(c.valid_until), max_uses: String(c.max_uses) })}><Pencil className="size-4" /></Button> },
          ]}
        />
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-xl font-bold"><PackagePlus className="size-5 text-violet-500" /> Paket eklentileri</h2>
          <Button size="sm" onClick={() => setAf({ ...EMPTY_A })}><Plus className="size-4" /> Eklenti ekle</Button>
        </div>
        <DataTable
          param="e"
          rows={as.data ? addons : null}
          loading={as.loading}
          error={as.error}
          retry={as.reload}
          rowKey={(a: any) => a.id}
          searchText={(a: any) => a.name + " " + (a.description || "")}
          searchPlaceholder="Eklenti ara"
          pageSize={8}
          empty={{ title: "Henüz eklenti yok", text: "Ek IP, yedek, SSL gibi eklentiler ekleyin.", action: <Button onClick={() => setAf({ ...EMPTY_A })}>Eklenti ekle</Button> }}
          columns={[
            { key: "n", header: "Eklenti", cell: (a: any) => <span className="font-semibold">{a.name}</span> },
            { key: "d", header: "Açıklama", hideOnMobile: true, cell: (a: any) => <span className="text-muted-foreground">{a.description || "—"}</span> },
            { key: "m", header: "Aylık", align: "right", cell: (a: any) => money(a.price_monthly) },
            { key: "y", header: "Yıllık", align: "right", hideOnMobile: true, cell: (a: any) => money(a.price_yearly) },
            { key: "s", header: "Durum", cell: (a: any) => <button className="min-h-8" onClick={() => toggle("addons", a, as.reload)} title="Durumu değiştir"><Badge on={a.active} /></button> },
            { key: "a", header: "", align: "right", cell: (a: any) => <Button size="sm" variant="ghost" aria-label={a.name + " eklentisini düzenle"} onClick={() => setAf({ ...a, price_monthly: String(a.price_monthly), price_yearly: String(a.price_yearly), description: a.description || "" })}><Pencil className="size-4" /></Button> },
          ]}
        />
        <p className="mt-3 text-xs text-muted-foreground">Fiyatlar KDV hariçtir. Eklentiler ve indirim, siparişin ilk faturasında kalem olarak görünür; yenileme faturaları paket tutarı üzerinden kesilir.</p>
      </section>

      <Dialog open={!!cf} onOpenChange={(o) => !o && setCf(null)}>
        <DialogContent>
          {cf && (<>
            <DialogHeader><DialogTitle>{cf.id ? "Kodu düzenle" : "İndirim kodu ekle"}</DialogTitle></DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1.5"><Label>Kod</Label><Input value={cf.code} onChange={(e) => setCf({ ...cf, code: e.target.value.toUpperCase() })} placeholder="YAZ25" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Tür</Label>
                  <select className="h-9 rounded-md border bg-background px-2 text-sm" value={cf.kind} onChange={(e) => setCf({ ...cf, kind: e.target.value })}><option value="yuzde">Yüzde (%)</option><option value="sabit">Sabit tutar (₺)</option></select></div>
                <div className="grid gap-1.5"><Label>Değer</Label><Input type="number" min="0" step="0.01" value={cf.value} onChange={(e) => setCf({ ...cf, value: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Başlangıç</Label><Input type="date" value={cf.valid_from} onChange={(e) => setCf({ ...cf, valid_from: e.target.value })} /></div>
                <div className="grid gap-1.5"><Label>Bitiş</Label><Input type="date" value={cf.valid_until} onChange={(e) => setCf({ ...cf, valid_until: e.target.value })} /></div>
              </div>
              <div className="grid gap-1.5"><Label>Kullanım sınırı (0 = sınırsız)</Label><Input type="number" min="0" value={cf.max_uses} onChange={(e) => setCf({ ...cf, max_uses: e.target.value })} /></div>
              <label className="flex items-center gap-2 text-sm"><Switch checked={cf.active} onCheckedChange={(v) => setCf({ ...cf, active: v })} /> Aktif</label>
            </div>
            <DialogFooter><Button variant="outline" onClick={() => setCf(null)}>Vazgeç</Button><Button disabled={busy} onClick={saveC}>{busy ? "Kaydediliyor…" : "Kaydet"}</Button></DialogFooter>
          </>)}
        </DialogContent>
      </Dialog>

      <Dialog open={!!af} onOpenChange={(o) => !o && setAf(null)}>
        <DialogContent>
          {af && (<>
            <DialogHeader><DialogTitle>{af.id ? "Eklentiyi düzenle" : "Eklenti ekle"}</DialogTitle></DialogHeader>
            <div className="grid gap-3">
              <div className="grid gap-1.5"><Label>Ad</Label><Input value={af.name} onChange={(e) => setAf({ ...af, name: e.target.value })} placeholder="Günlük yedek" /></div>
              <div className="grid gap-1.5"><Label>Açıklama</Label><Input value={af.description} onChange={(e) => setAf({ ...af, description: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-1.5"><Label>Aylık fiyat (₺)</Label><Input type="number" min="0" step="0.01" value={af.price_monthly} onChange={(e) => setAf({ ...af, price_monthly: e.target.value })} /></div>
                <div className="grid gap-1.5"><Label>Yıllık fiyat (₺)</Label><Input type="number" min="0" step="0.01" value={af.price_yearly} onChange={(e) => setAf({ ...af, price_yearly: e.target.value })} /></div>
              </div>
              <label className="flex items-center gap-2 text-sm"><Switch checked={af.active} onCheckedChange={(v) => setAf({ ...af, active: v })} /> Satışta</label>
            </div>
            <DialogFooter><Button variant="outline" onClick={() => setAf(null)}>Vazgeç</Button><Button disabled={busy} onClick={saveA}>{busy ? "Kaydediliyor…" : "Kaydet"}</Button></DialogFooter>
          </>)}
        </DialogContent>
      </Dialog>
    </div>
  );
}
