import { useState } from "react";
import { Plug, Pencil, Plus, Trash2, Package, Activity, ShieldCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, PANELS } from "./api";
import { useLoad, Loading, ErrorBox, Empty, PanelBadge } from "./common";
import { PanelOpt } from "./AdminShared";
import DataTable from "./panel/DataTable";
import ConfirmDialog from "./panel/ConfirmDialog";

const EMPTY = { name: "", kind: "cpanel", address: "", username: "", secret: "", insecure: false };
const KEY_LABEL: Record<string, string> = { cpanel: "WHM API token", plesk: "Plesk API anahtarı", directadmin: "DirectAdmin login key" };
const ADDR_HINT: Record<string, string> = { cpanel: "https://sunucu.ornek.com:2087", plesk: "https://sunucu.ornek.com:8443", directadmin: "https://sunucu.ornek.com:2222" };

function pick(p: any, ...k: string[]) {
  for (const x of k) if (p?.[x]) {
    const v = String(p[x]);
    if (x === "host" && !/^https?:\/\//.test(v)) return "https://" + v + (p.port ? ":" + p.port : "");
    return v;
  }
  return "";
}

export default function PanelConnections({ onExpired }: { onExpired: () => void }) {
  const { data, error, loading, reload } = useLoad<any>("panels", onExpired);
  const logs = useLoad<any>("panels?log=1", onExpired);
  const [edit, setEdit] = useState<any>(null);
  const [f, setF] = useState<any>(EMPTY);
  const [busy, setBusy] = useState<string>("");
  const [results, setResults] = useState<Record<string, any>>({});
  const [pk, setPk] = useState<Record<string, any>>({});
  const [delAsk, setDelAsk] = useState<any>(null);

  const run = async (path: string, method: string, body?: any) => {
    try { return await api<any>(path, method, body); }
    catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); return null; }
  };
  const open = (p: any) => { setEdit(p || {}); setF(p ? { ...EMPTY, name: p.name || "", kind: p.kind || "cpanel", address: pick(p, "host", "address", "url"), username: p.username || "", insecure: !!p.insecure } : EMPTY); };
  const save = async () => {
    const r = await run("panels" + (edit?.id ? "?id=" + edit.id : ""), "POST", f);
    if (r) { toast.success("Panel bağlantısı kaydedildi."); setEdit(null); reload(); logs.reload(); }
  };
  const del = async (p: any) => {
    setDelAsk(null);
    if (await run("panels?id=" + p.id, "DELETE")) { toast.success("Bağlantı silindi."); reload(); }
  };
  const test = async (p: any) => {
    setBusy("t" + p.id);
    const r = await run("panels?test=1&id=" + p.id, "POST");
    setBusy("");
    if (r) { const x = r.result ?? r; setResults((s) => ({ ...s, [p.id]: x })); (x.ok === false ? toast.error : toast.success)(x.message || (x.ok === false ? "Bağlantı kurulamadı." : "Bağlantı başarılı.")); logs.reload(); }
  };
  const packages = async (p: any) => {
    setBusy("p" + p.id);
    const r = await run("panels?packages=1&id=" + p.id);
    setBusy("");
    if (r) { setPk((s) => ({ ...s, [p.id]: r.result ?? r })); logs.reload(); }
  };

  const list = data?.panels || [];
  const logList = logs.data?.log || [];
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-sm text-muted-foreground">
        <span className="flex items-center gap-2"><ShieldCheck className="size-4 text-emerald-500" /> API anahtarı sunucuda şifreli saklanır; kaydedildikten sonra bir daha gösterilmez.</span>
        <Button onClick={() => open(null)}><Plus className="size-4" /> Panel bağlantısı ekle</Button>
      </div>

      {loading && !data ? <Loading /> : error ? <ErrorBox message={error} retry={reload} /> : list.length === 0 ? <Empty title="Panel bağlantısı yok" text="cPanel/WHM, Plesk veya DirectAdmin sunucunuzu API anahtarıyla bağlayın." /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((p: any) => {
            const res = results[p.id];
            const names: any = pk[p.id];
            const arr: string[] = Array.isArray(names) ? names : Array.isArray(names?.packages) ? names.packages : Array.isArray(names?.items) ? names.items : [];
            return (
              <div key={p.id} className="flex h-full flex-col rounded-2xl border bg-card p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2"><Plug className="size-5 text-primary" /><p className="font-bold">{p.name}</p></div>
                  <PanelBadge panel={p.kind} />
                </div>
                <p className="mt-2 break-all text-sm text-muted-foreground">{pick(p, "host", "address", "url")}{p.username ? " · " + p.username : ""}</p>
                {p.insecure && <p className="mt-1 text-xs font-semibold text-amber-600 dark:text-amber-300">Kendinden imzalı sertifikaya izin verilir</p>}
                {res && <p className={"mt-3 rounded-xl px-3 py-2 text-sm " + (res.ok === false ? "bg-rose-500/10 text-rose-700 dark:text-rose-300" : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300")}>{res.message || (res.ok === false ? "Bağlantı kurulamadı." : "Bağlantı başarılı.")}</p>}
                {names && (
                  <div className="mt-3">
                    <p className="text-xs font-bold uppercase text-muted-foreground">Panelden gelen paketler</p>
                    {names.ok === false ? <p className="mt-1 text-sm text-rose-600">{names.message}</p> : arr.length === 0 ? <p className="mt-1 text-sm text-muted-foreground">Panelde paket bulunamadı.</p> : <div className="mt-2 flex flex-wrap gap-2">{arr.map((n) => <code key={n} className="rounded-md bg-muted px-2 py-1 text-xs">{n}</code>)}</div>}
                  </div>
                )}
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => test(p)}>{busy === "t" + p.id ? <Loader2 className="size-4 animate-spin" /> : <Activity className="size-4" />} Bağlantıyı test et</Button>
                  <Button size="sm" variant="outline" disabled={!!busy} onClick={() => packages(p)}>{busy === "p" + p.id ? <Loader2 className="size-4 animate-spin" /> : <Package className="size-4" />} Paketleri çek</Button>
                  <span className="ml-auto flex gap-1"><Button size="icon" variant="ghost" aria-label={p.name + " bağlantısını düzenle"} onClick={() => open(p)}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={p.name + " bağlantısını sil"} onClick={() => setDelAsk(p)}><Trash2 className="size-4 text-rose-500" /></Button></span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-2xl border bg-card">
        <div className="flex items-center justify-between border-b px-5 py-3"><p className="font-bold">İşlem günlüğü</p><Button size="sm" variant="ghost" onClick={logs.reload}>Yenile</Button></div>
        <div className="p-3">
          <DataTable
            param="l"
            rows={logs.data ? logList : null}
            loading={logs.loading}
            error={logs.error}
            retry={logs.reload}
            rowKey={(l: any) => l.id ?? JSON.stringify(l)}
            searchText={(l: any) => [l.panel_name, l.panel, l.action, l.message, l.result].join(" ")}
            searchPlaceholder="Günlükte ara"
            pageSize={8}
            empty={{ title: "Henüz panel işlemi yok", text: "Bağlantı testi, paket çekme ve hesap işlemleri burada kaydedilir." }}
            columns={[
              { key: "t", header: "Zaman", cell: (l: any) => <span className="text-muted-foreground">{String(l.created_at || l.time || l.at || "").replace("T", " ").slice(0, 19)}</span> },
              { key: "p", header: "Panel", hideOnMobile: true, cell: (l: any) => l.panel_name || l.panel || l.panel_id || "—" },
              { key: "a", header: "Eylem", cell: (l: any) => <code>{l.action || l.eylem || "—"}</code> },
              { key: "s", header: "Sonuç", cell: (l: any) => <span className={l.ok === false ? "font-bold text-rose-600" : "font-bold text-emerald-600"}>{l.ok === false ? "✕ Hata" : "✓ Başarılı"}</span> },
              { key: "m", header: "Mesaj", hideOnMobile: true, cell: (l: any) => <span className="line-clamp-2 text-muted-foreground" title={l.message}>{l.message || l.result || ""}</span> },
            ]}
          />
        </div>
      </div>

      <ConfirmDialog open={!!delAsk} title={(delAsk?.name || "") + " bağlantısı silinsin mi?"} text="Bağlantı kaydı silinir; panelde değişiklik yapılmaz. Etkin sunucularda kullanılıyorsa silme reddedilir." onConfirm={() => del(delAsk)} onCancel={() => setDelAsk(null)} />
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.id ? "Bağlantıyı düzenle" : "Yeni panel bağlantısı"}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-2"><Label>Ad</Label><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Frankfurt WHM" /></div>
            <div className="grid gap-2"><Label>Panel türü</Label>
              <PanelOpt value={f.kind} onChange={(v) => setF({ ...f, kind: v })} />
            </div>
            <div className="grid gap-2"><Label>Adres</Label><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder={ADDR_HINT[f.kind]} /></div>
            <div className="grid gap-2"><Label>Kullanıcı</Label><Input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} placeholder={f.kind === "cpanel" ? "root" : f.kind === "plesk" ? "admin" : "admin"} autoComplete="off" /></div>
            <div className="grid gap-2"><Label>{KEY_LABEL[f.kind]}</Label><Input type="password" autoComplete="new-password" value={f.secret} onChange={(e) => setF({ ...f, secret: e.target.value })} placeholder={edit?.id ? "Boş bırakılırsa eskisi kalır" : ""} />
              <p className="text-xs text-muted-foreground">{f.kind === "plesk" ? "Parola değil: sunucuda «plesk bin secret_key -c» komutuyla oluşturulan anahtarı yapıştırın (örn. 8c1f…-…-…). Kullanıcı: admin." : f.kind === "cpanel" ? "Parola değil: WHM › Manage API Tokens bölümünde oluşturulan token." : "Parola değil: DirectAdmin › Login Keys bölümünde oluşturulan anahtar."}</p></div>
            <label className="flex items-center justify-between rounded-xl border p-3 text-sm">Kendinden imzalı sertifikaya izin ver<Switch checked={!!f.insecure} onCheckedChange={(v) => setF({ ...f, insecure: v })} /></label>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setEdit(null)}>Vazgeç</Button><Button onClick={save}>Kaydet ve dene</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
