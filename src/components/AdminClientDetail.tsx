import { useState } from "react";
import { Trash2, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDate, money } from "./api";
import { useLoad, ErrorBox, Empty, StatusBadge } from "./common";
import { OrderBadge } from "./Orders";
import { call, type P } from "./AdminShared";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";
import { ADMIN_BASE } from "./panel/adminNav";

const TABS = ["genel", "hizmetler", "faturalar", "siparisler", "destek", "notlar"];
const CYCLE: Record<string, string> = { monthly: "Aylık", yearly: "Yıllık", aylik: "Aylık", yillik: "Yıllık" };
const link = "font-semibold text-primary hover:underline";

function NotFound({ error }: { error: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <UserX className="size-10 text-muted-foreground" />
      <h2 className="text-xl font-extrabold">Müşteri bulunamadı</h2>
      <p className="text-sm text-muted-foreground">{error || "Bu numaraya ait bir hesap yok ya da silinmiş olabilir."}</p>
      <a href={"#" + ADMIN_BASE + "/musteriler"}><Button variant="outline">Müşteri listesine dön</Button></a>
    </div>
  );
}

export function AdminClientDetail({ id, onExpired, me }: P & { id: string; me: any }) {
  const { data, error, loading, reload } = useLoad<any>("admin-clients?id=" + encodeURIComponent(id), onExpired);
  const [tabQ, setTab] = useUrlState("tab", "genel");
  const tab = TABS.includes(tabQ) ? tabQ : "genel";
  const [note, setNote] = useState("");
  const [noteErr, setNoteErr] = useState("");
  const [askDel, setAskDel] = useState(false);
  const [delNote, setDelNote] = useState<any>(null);

  if (loading && !data) return <div className="grid gap-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-24 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (error && (!data || /bulunamad/i.test(error))) return /bulunamad/i.test(error) ? <NotFound error={error} /> : <ErrorBox message={error} retry={reload} />;
  if (!data) return null;
  const c = data.client, svcs: any[] = data.services || [], invs: any[] = data.invoices || [], ords: any[] = data.orders || [], tks: any[] = data.tickets || [], notes: any[] = data.notes || [];
  const isMe = String(c.id) === String(me.id);
  const open = svcs.filter((s) => s.status !== "feshedildi").length;

  const addNote = async () => {
    if (note.trim().length < 2) { setNoteErr("Not en az 2 karakter olmalı."); return; }
    setNoteErr("");
    if (await call(onExpired, "admin-clients", "POST", { action: "note", user_id: c.id, body: note }, "Not eklendi.")) { setNote(""); reload(); }
  };
  const removeNote = async () => { const n = delNote; setDelNote(null); if (n && (await call(onExpired, "admin-clients?note=" + n.id, "DELETE", undefined, "Not silindi."))) reload(); };
  const removeClient = async () => {
    setAskDel(false);
    if (await call(onExpired, "admin-clients?id=" + c.id, "DELETE", undefined, "Hesap silindi.")) { window.location.hash = "#" + ADMIN_BASE + "/musteriler"; }
  };
  const empty = (t: string) => ({ title: t, text: "Bu müşteriye ait kayıt oluştuğunda burada listelenir." });
  const withCount = (n: number) => (n ? " (" + n + ")" : "");

  return (
    <div className="grid gap-5">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href={"#" + ADMIN_BASE + "/musteriler"}>Müşteriler</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>{c.name}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">{c.name}</h2><StatusBadge status={c.role} /></div>
          <p className="text-sm text-muted-foreground">@{c.login} · Hesap no #{c.id}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setTab("notlar")}>Not ekle</Button>
          {!isMe && <Button variant="outline" onClick={() => setAskDel(true)}><Trash2 className="size-4 text-rose-500" /> Hesabı sil</Button>}
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto"><TabsList>
          <TabsTrigger value="genel">Genel bakış</TabsTrigger>
          <TabsTrigger value="hizmetler">Hizmetler{withCount(svcs.length)}</TabsTrigger>
          <TabsTrigger value="faturalar">Faturalar{withCount(invs.length)}</TabsTrigger>
          <TabsTrigger value="siparisler">Siparişler{withCount(ords.length)}</TabsTrigger>
          <TabsTrigger value="destek">Destek{withCount(tks.length)}</TabsTrigger>
          <TabsTrigger value="notlar">Notlar{withCount(notes.length)}</TabsTrigger>
        </TabsList></div>

        <TabsContent value="genel" className="mt-4 grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[["Açık hizmet", String(open)], ["Ödenmemiş borç", money(c.unpaid)], ["Fatura", String(invs.length)], ["Açık destek talebi", String(tks.filter((t) => t.status !== "kapali").length)]].map(([l, v]) => (
              <div key={l} className="rounded-2xl border bg-card p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="text-xl font-extrabold">{v}</p></div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border bg-card p-5">
              <p className="mb-2 font-bold">Son hizmetler</p>
              {svcs.length === 0 ? <p className="text-sm text-muted-foreground">Hizmet yok.</p> : svcs.slice(0, 4).map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 border-b py-2 text-sm last:border-0"><a href={adminLink.service(s.id)} className={link + " truncate"}>{s.domain}</a><StatusBadge status={s.status} /></div>
              ))}
            </div>
            <div className="rounded-2xl border bg-card p-5">
              <p className="mb-2 font-bold">Son faturalar</p>
              {invs.length === 0 ? <p className="text-sm text-muted-foreground">Fatura yok.</p> : invs.slice(0, 4).map((i) => (
                <div key={i.id} className="flex items-center justify-between gap-3 border-b py-2 text-sm last:border-0"><a href={adminLink.invoice(i.id)} className={link}>{i.number}</a><span className="text-muted-foreground">{money(i.amount)}</span><StatusBadge status={i.status} /></div>
              ))}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="hizmetler" className="mt-4">
          <DataTable rows={svcs} param="s" rowKey={(s: any) => s.id} rowHref={(s: any) => adminLink.service(s.id)} searchText={(s: any) => s.domain + " " + (s.product_name || "")} searchPlaceholder="Alan adı veya paket ara" pageSize={8} empty={empty("Hizmet yok")} columns={[
            { key: "d", header: "Alan adı", cell: (s: any) => <a href={adminLink.service(s.id)} className={link}>{s.domain}</a> },
            { key: "p", header: "Paket", hideOnMobile: true, cell: (s: any) => s.product_name || "—" },
            { key: "n", header: "Vade", hideOnMobile: true, cell: (s: any) => fmtDate(s.next_due) },
            { key: "a", header: "Tutar", align: "right", cell: (s: any) => money(s.amount) },
            { key: "st", header: "Durum", cell: (s: any) => <StatusBadge status={s.status} /> },
          ]} />
        </TabsContent>

        <TabsContent value="faturalar" className="mt-4">
          <DataTable rows={invs} param="i" rowKey={(i: any) => i.id} rowHref={(i: any) => adminLink.invoice(i.id)} searchText={(i: any) => i.number + " " + (i.domain || "")} searchPlaceholder="Fatura no veya alan adı ara" pageSize={8} empty={empty("Fatura yok")} columns={[
            { key: "n", header: "Fatura no", cell: (i: any) => <a href={adminLink.invoice(i.id)} className={link}>{i.number}</a> },
            { key: "d", header: "Alan adı", hideOnMobile: true, cell: (i: any) => i.domain || "—" },
            { key: "v", header: "Vade", hideOnMobile: true, cell: (i: any) => fmtDate(i.due_date) },
            { key: "a", header: "Tutar", align: "right", cell: (i: any) => money(i.amount) },
            { key: "st", header: "Durum", cell: (i: any) => <StatusBadge status={i.status} /> },
          ]} />
        </TabsContent>

        <TabsContent value="siparisler" className="mt-4">
          <DataTable rows={ords} param="o" rowKey={(o: any) => o.id} rowHref={(o: any) => adminLink.order(o.id)} searchText={(o: any) => (o.domain || "") + " " + (o.tracking_code || "") + " " + (o.product_name || "")} searchPlaceholder="Alan adı veya kod ara" pageSize={8} empty={empty("Sipariş yok")} columns={[
            { key: "d", header: "Alan adı", cell: (o: any) => <a href={adminLink.order(o.id)} className={link}>{o.domain || "Sipariş #" + o.id}</a> },
            { key: "p", header: "Paket", hideOnMobile: true, cell: (o: any) => o.product_name || "—" },
            { key: "c", header: "Dönem", hideOnMobile: true, cell: (o: any) => CYCLE[o.cycle] || o.cycle || "—" },
            { key: "t", header: "Toplam", align: "right", cell: (o: any) => money(o.total) },
            { key: "st", header: "Durum", cell: (o: any) => <OrderBadge status={o.status} /> },
          ]} />
        </TabsContent>

        <TabsContent value="destek" className="mt-4">
          <DataTable rows={tks} param="t" rowKey={(t: any) => t.id} rowHref={(t: any) => adminLink.ticket(t.id)} searchText={(t: any) => t.subject} searchPlaceholder="Konu ara" pageSize={8} empty={empty("Destek talebi yok")} columns={[
            { key: "s", header: "Konu", cell: (t: any) => <a href={adminLink.ticket(t.id)} className={link}>{t.subject}</a> },
            { key: "d", header: "Bölüm", hideOnMobile: true, cell: (t: any) => t.department },
            { key: "u", header: "Güncelleme", hideOnMobile: true, cell: (t: any) => fmtDate(t.updated_at) },
            { key: "st", header: "Durum", cell: (t: any) => <StatusBadge status={t.status} /> },
          ]} />
        </TabsContent>

        <TabsContent value="notlar" className="mt-4 grid gap-4">
          <div className="grid gap-2 rounded-2xl border bg-card p-5">
            <Label htmlFor="note">Yeni not</Label>
            <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Yalnız yöneticilerin gördüğü iç not" />
            <p className="text-xs text-muted-foreground">Notlar müşteriye gösterilmez.</p>
            {noteErr && <p className="text-xs text-rose-600">{noteErr}</p>}
            <div><Button onClick={addNote}>Notu kaydet</Button></div>
          </div>
          {notes.length === 0 ? <Empty title="Not yok" text="Bu müşteri hakkında iç notları buraya yazabilirsiniz." /> : notes.map((n) => (
            <div key={n.id} className="flex items-start justify-between gap-3 rounded-2xl border bg-card p-4">
              <div className="min-w-0"><p className="whitespace-pre-wrap break-words text-sm">{n.body}</p><p className="mt-1 text-xs text-muted-foreground">{n.author || "Yönetici"} · {fmtDate(n.created_at)}</p></div>
              <Button size="icon" variant="ghost" aria-label="Notu sil" onClick={() => setDelNote(n)}><Trash2 className="size-4 text-rose-500" /></Button>
            </div>
          ))}
        </TabsContent>
      </Tabs>

      <AlertDialog open={askDel} onOpenChange={setAskDel}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Hesap silinsin mi?</AlertDialogTitle><AlertDialogDescription>{c.name} hesabı kalıcı olarak silinir. Açık hizmeti varsa silinemez.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction onClick={removeClient}>Sil</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!delNote} onOpenChange={(o) => !o && setDelNote(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Not silinsin mi?</AlertDialogTitle><AlertDialogDescription>Bu işlem geri alınamaz.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction onClick={removeNote}>Sil</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
