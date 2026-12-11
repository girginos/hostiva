import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api } from "./api";
import { useLoad } from "./common";
import { Opt, PanelOpt, type P } from "./AdminShared";

const EMPTY_S = { name: "", hostname: "", ip: "", ns1: "", ns2: "", mail_host: "", login_url: "", panel: "cpanel", max_accounts: "200", active: true, panel_id: "" };

export default function ServerForm({ edit, onClose, onSaved, onExpired }: P & { edit: any; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<any>(EMPTY_S);
  const [formErr, setFormErr] = useState("");
  const [errs, setErrs] = useState<Record<string, string>>({});
  const pl = useLoad<any>("panels", onExpired);
  const panelList: any[] = pl.data?.panels || [];
  useEffect(() => {
    setFormErr(""); setErrs({});
    setF(edit?.id ? { ...EMPTY_S, ...edit, ns1: edit.ns1 || "", ns2: edit.ns2 || "", mail_host: edit.mail_host || "", login_url: edit.login_url || "", max_accounts: String(edit.max_accounts), panel_id: edit.panel_id ? String(edit.panel_id) : "" } : EMPTY_S);
  }, [edit]);
  const save = async () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = "Sunucu adı en az 2 karakter olmalı.";
    if (!f.hostname.trim()) e.hostname = "Sunucu adresini yazın.";
    if (!(Number(f.max_accounts) >= 1)) e.max_accounts = "En az 1 hesap girin.";
    setErrs(e); setFormErr("");
    if (Object.keys(e).length) return;
    try {
      await api(edit?.id ? "servers?id=" + edit.id : "servers", edit?.id ? "PUT" : "POST", { ...f, max_accounts: Number(f.max_accounts), panel_id: f.panel_id ? Number(f.panel_id) : 0 });
      toast.success(edit?.id ? "Sunucu güncellendi." : "Sunucu eklendi.");
      onClose(); onSaved();
    } catch (er: any) { if (er.status === 401) onExpired(); else setFormErr(er.message || "Kaydedilemedi."); }
  };
  const field = (k: string, l: string, ph?: string) => (
    <div className="grid gap-2"><Label htmlFor={"sf-" + k}>{l}</Label><Input id={"sf-" + k} value={f[k]} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} aria-invalid={!!errs[k]} />{errs[k] && <p role="alert" className="text-xs font-semibold text-rose-600">{errs[k]}</p>}</div>
  );
  return (
    <Dialog open={!!edit} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{edit?.id ? "Sunucuyu düzenle" : "Yeni sunucu"}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          {field("name", "Ad", "İstanbul-01")}
          <div className="grid gap-3 sm:grid-cols-2">{field("hostname", "Sunucu adresi", "srv1.ornek.com")}{field("ip", "IP")}</div>
          <div className="grid gap-3 sm:grid-cols-2">{field("ns1", "NS1", "ns1.ornek.com")}{field("ns2", "NS2", "ns2.ornek.com")}</div>
          <div className="grid gap-3 sm:grid-cols-2">{field("mail_host", "Posta sunucusu (MX)", "mail.ornek.com")}{field("login_url", "Panel giriş adresi (isteğe bağlı)", "https://srv1.ornek.com:2083")}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2"><Label>Panel</Label><PanelOpt value={f.panel} onChange={(v) => setF({ ...f, panel: v, panel_id: "" })} /></div>
            <div className="grid gap-2"><Label htmlFor="sf-max">En çok hesap</Label><Input id="sf-max" type="number" min="1" value={f.max_accounts} onChange={(e) => setF({ ...f, max_accounts: e.target.value })} aria-invalid={!!errs.max_accounts} />{errs.max_accounts && <p role="alert" className="text-xs font-semibold text-rose-600">{errs.max_accounts}</p>}</div>
          </div>
          <div className="grid gap-2"><Label>Panel bağlantısı</Label><Opt value={f.panel_id || "none"} onChange={(v) => setF({ ...f, panel_id: v === "none" ? "" : v })} items={[["none", "Seçilmedi"], ...(panelList.filter((p) => p.kind === f.panel).map((p) => [String(p.id), p.name]) as [string, string][])]} /><p className="text-xs text-muted-foreground">Hesap açma, askıya alma ve silme bu bağlantı üzerinden yapılır. Bağlantılar «Panel bağlantıları» bölümünden eklenir.</p></div>
          <label className="flex items-center justify-between rounded-xl border p-3 text-sm">Yeni hesaplara açık<Switch checked={!!f.active} onCheckedChange={(v) => setF({ ...f, active: v })} /></label>
          {formErr && <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm font-semibold text-rose-600 dark:text-rose-300">{formErr}</p>}
        </div>
        <DialogFooter><Button variant="outline" onClick={onClose}>Vazgeç</Button><Button onClick={save}>Kaydet</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
