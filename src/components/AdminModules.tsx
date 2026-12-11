import { useState } from "react";
import { Settings2, Plug, ShieldOff, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useLoad, Loading, ErrorBox, Empty, PanelBadge } from "./common";
import { call, type P } from "./AdminShared";
import { fmtDate } from "./api";

export function AdminModules({ onExpired }: P) {
  const { data, error, loading, reload } = useLoad<any>("modules?all=1", onExpired);
  const [confirm, setConfirm] = useState<any>(null);
  const [edit, setEdit] = useState<any>(null);
  const [f, setF] = useState({ port: "", login: false });
  const [busy, setBusy] = useState(false);

  const toggle = async (m: any, enabled: boolean) => {
    setBusy(true);
    const r = await call(onExpired, "modules?id=" + m.id, "PUT", { enabled }, m.name + (enabled ? " modülü açıldı." : " modülü kapatıldı."));
    setBusy(false);
    setConfirm(null);
    if (r) reload();
  };
  const openEdit = (m: any) => { setEdit(m); setF({ port: m.settings?.port || "", login: m.settings?.login === "true" }); };
  const save = async () => {
    setBusy(true);
    const r = await call(onExpired, "modules?id=" + edit.id, "PUT", { settings: { port: f.port.trim(), login: f.login } }, "Modül ayarları kaydedildi.");
    setBusy(false);
    if (r) { setEdit(null); reload(); }
  };

  if (loading) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const list: any[] = data?.modules || [];
  if (list.length === 0) return <Empty title="Tanımlı modül yok" text="Panel modülleri kurulduğunda burada listelenir." />;

  return (
    <div className="grid gap-5">
      <p className="max-w-3xl text-sm text-muted-foreground">Kapatılan modülün türünde yeni paket, sunucu ve panel bağlantısı eklenemez; Paketler sayfasında “Satışa kapalı” görünür, yeni sipariş reddedilir ve hizmetlerde panel eylemleri (hesap açma, askıya alma, kullanım okuma vb.) yapılamaz. Modül açılınca hepsi geri gelir. Mevcut kayıtlar silinmez.</p>
      <div className="grid gap-5 lg:grid-cols-3">
        {list.map((m) => (
          <div key={m.id} className={"flex flex-col rounded-2xl border bg-card p-6 " + (m.enabled ? "" : "opacity-90")}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">{m.enabled ? <Plug className="size-5" /> : <ShieldOff className="size-5" />}</span>
                <div><h2 className="text-lg font-bold">{m.name}</h2><PanelBadge panel={m.kind} /></div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Switch checked={m.enabled} disabled={busy} aria-label={m.name + " modülünü " + (m.enabled ? "kapat" : "aç")} onCheckedChange={(v) => (v ? toggle(m, true) : setConfirm(m))} />
                <Badge variant={m.enabled ? "default" : "secondary"}>{m.enabled ? "Açık" : "Kapalı"}</Badge>
              </div>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">{m.description}</p>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
              {[["Paket", m.products], ["Sunucu", m.servers], ["Hizmet", m.services]].map(([l, v]) => (
                <div key={l} className="rounded-xl bg-muted p-2"><dt className="text-xs text-muted-foreground">{l}</dt><dd className="text-lg font-extrabold">{v}</dd></div>
              ))}
            </dl>
            <div className="mt-4 grid gap-1 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Varsayılan port</span><span className="font-semibold">{m.settings?.port || "—"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Tek tıkla giriş</span><span className="font-semibold">{m.kind === "directadmin" ? "Desteklenmez" : m.settings?.login === "true" ? "Açık" : "Kapalı"}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Güncelleme</span><span className="font-semibold">{fmtDate(m.updated_at)}</span></div>
            </div>
            <div className="mt-auto pt-5"><Button variant="outline" className="w-full" onClick={() => openEdit(m)}><Settings2 className="size-4" /> Ayarlar</Button></div>
          </div>
        ))}
      </div>

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.name} modülü kapatılsın mı?</AlertDialogTitle>
            <AlertDialogDescription>Bu türde {confirm?.products} paket ve {confirm?.services} hizmet var. Kapatınca yeni sipariş alınmaz ve bu hizmetlerde panel eylemleri yapılamaz; kayıtlar silinmez. İstediğiniz an yeniden açabilirsiniz.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={() => toggle(confirm, false)}>Modülü kapat</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{edit?.name} ayarları</DialogTitle><DialogDescription>Panel bağlantısı eklenirken adreste port yazılmazsa varsayılan port kullanılır.</DialogDescription></DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2"><Label htmlFor="mport">Varsayılan port</Label><Input id="mport" inputMode="numeric" value={f.port} onChange={(e) => setF({ ...f, port: e.target.value.replace(/\D/g, "") })} placeholder="8443" /><p className="text-xs text-muted-foreground">1 ile 65535 arası.</p></div>
            <div className="flex items-center justify-between gap-3 rounded-xl border p-3">
              <div><Label htmlFor="mlogin" className="flex items-center gap-2"><KeyRound className="size-4" /> Tek tıkla panele giriş</Label><p className="text-xs text-muted-foreground">{edit?.kind === "directadmin" ? "DirectAdmin bu özelliği desteklemez." : "Müşteri hizmet sayfasından şifresiz girer."}</p></div>
              <Switch id="mlogin" checked={f.login} disabled={edit?.kind === "directadmin"} onCheckedChange={(v) => setF({ ...f, login: v })} />
            </div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setEdit(null)}>Vazgeç</Button><Button disabled={busy} onClick={save}>{busy ? "Kaydediliyor…" : "Kaydet"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
