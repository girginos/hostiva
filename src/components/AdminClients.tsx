import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { money } from "./api";
import { useLoad, StatusBadge } from "./common";
import { call, Opt, type P } from "./AdminShared";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";

export function AdminClients({ onExpired, me }: P & { me: any }) {
  const { data, error, loading, reload } = useLoad<any>("admin-clients", onExpired);
  const [role, setRole] = useUrlState("role", "all");
  const [dlg, setDlg] = useState(false);
  const [del, setDel] = useState<any>(null);
  const [f, setF] = useState({ login: "", password: "", name: "", role: "uye" });
  const [err, setErr] = useState<Record<string, string>>({});

  const rows = (data?.clients || []).filter((c: any) => role === "all" || c.role === role);
  const add = async () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = "Ad en az 2 karakter olmalı.";
    if (f.login.trim().length < 3) e.login = "Kullanıcı adı en az 3 karakter olmalı.";
    if (f.password.length < 8) e.password = "Parola en az 8 karakter olmalı.";
    setErr(e);
    if (Object.keys(e).length) return;
    if (await call(onExpired, "admin-clients", "POST", f, "Hesap eklendi.")) { setDlg(false); setF({ login: "", password: "", name: "", role: "uye" }); reload(); }
  };
  const remove = async () => {
    const c = del; setDel(null);
    if (c && (await call(onExpired, "admin-clients?id=" + c.id, "DELETE", undefined, "Hesap silindi."))) reload();
  };

  return (
    <>
      <DataTable
        rows={data?.clients}
        loading={loading}
        error={error}
        retry={reload}
        rowKey={(c: any) => c.id}
        rowHref={(c: any) => adminLink.customer(c.id)}
        searchText={(c: any) => c.name + " " + c.login}
        searchPlaceholder="Ad veya kullanıcı adı ara"
        filters={<div className="w-44"><Opt value={role} onChange={setRole} items={[["all", "Tüm roller"], ["uye", "Müşteri"], ["yonetici", "Yönetici"]]} /></div>}
        activeFilters={role !== "all" ? [{ label: "Rol: " + (role === "uye" ? "Müşteri" : "Yönetici"), clear: () => setRole("all") }] : []}
        toolbar={<Button onClick={() => setDlg(true)}><Plus className="size-4" /> Hesap ekle</Button>}
        empty={{ title: "Henüz hesap yok", text: "İlk müşteri hesabını ekleyin.", action: <Button onClick={() => setDlg(true)}>Hesap ekle</Button> }}
        columns={[
          { key: "name", header: "Ad", cell: (c: any) => <a href={adminLink.customer(c.id)} className="font-semibold text-primary hover:underline">{c.name}</a> },
          { key: "login", header: "Kullanıcı adı", hideOnMobile: true, cell: (c: any) => <span className="text-muted-foreground">@{c.login}</span> },
          { key: "role", header: "Rol", cell: (c: any) => <StatusBadge status={c.role} /> },
          { key: "services", header: "Hizmet", align: "right", hideOnMobile: true, cell: (c: any) => c.services },
          { key: "unpaid", header: "Borç", align: "right", cell: (c: any) => money(c.unpaid) },
          { key: "x", header: "", className: "w-12", align: "right", cell: (c: any) => String(c.id) !== String(me.id) && <Button size="icon" variant="ghost" aria-label={c.name + " hesabını sil"} onClick={(e) => { e.stopPropagation(); setDel(c); }}><Trash2 className="size-4 text-rose-500" /></Button> },
        ]}
      />
      <Dialog open={dlg} onOpenChange={setDlg}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yeni hesap</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-2"><Label htmlFor="c-name">Ad soyad / firma</Label><Input id="c-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />{err.name && <p className="text-xs text-rose-600">{err.name}</p>}</div>
            <div className="grid gap-2"><Label htmlFor="c-login">Kullanıcı adı</Label><Input id="c-login" value={f.login} onChange={(e) => setF({ ...f, login: e.target.value })} />{err.login && <p className="text-xs text-rose-600">{err.login}</p>}</div>
            <div className="grid gap-2"><Label htmlFor="c-pw">Geçici parola</Label><Input id="c-pw" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><p className="text-xs text-muted-foreground">En az 8 karakter.</p>{err.password && <p className="text-xs text-rose-600">{err.password}</p>}</div>
            <div className="grid gap-2"><Label>Rol</Label><Opt value={f.role} onChange={(v) => setF({ ...f, role: v })} items={[["uye", "Müşteri"], ["yonetici", "Yönetici"]]} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setDlg(false)}>Vazgeç</Button><Button onClick={add}>Ekle</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Hesap silinsin mi?</AlertDialogTitle><AlertDialogDescription>{del?.name} hesabı kalıcı olarak silinir. Açık hizmeti olan hesap silinemez.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction onClick={remove}>Sil</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
