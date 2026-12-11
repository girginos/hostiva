import { useState } from "react";
import { LifeBuoy, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, fmtDate } from "./api";
import { useLoad, ErrorBox, StatusBadge } from "./common";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";

const DEPTS: Record<string, string> = { teknik: "Teknik destek", fatura: "Fatura", satis: "Satış" };
const PRIOS: Record<string, string> = { dusuk: "Düşük", orta: "Orta", yuksek: "Yüksek" };
const STAT: Record<string, string> = { acik: "Açık", yanitlandi: "Yanıtlandı", kapali: "Kapalı" };
const TABS = ["yazisma", "ayrinti"];
const link = "font-semibold text-primary hover:underline";

function NewTicket({ open, onOpenChange, onExpired }: { open: boolean; onOpenChange: (b: boolean) => void; onExpired: () => void }) {
  const [form, setForm] = useState({ subject: "", department: "teknik", priority: "orta", message: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const e: Record<string, string> = {};
    if (form.subject.trim().length < 3) e.subject = "Konu en az 3 karakter olmalı.";
    if (form.message.trim().length < 10) e.message = "Mesaj en az 10 karakter olmalı.";
    setErrs(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await api("tickets", "POST", form);
      toast.success("Talebiniz açıldı.");
      onOpenChange(false);
      setForm({ subject: "", department: "teknik", priority: "orta", message: "" });
      window.location.hash = "#/panel/tickets/" + r.ticket.id;
    } catch (er: any) { if (er.status === 401) onExpired(); toast.error(er.message); }
    finally { setBusy(false); }
  };
  const sel = "h-11 w-full rounded-md border bg-card px-3 text-sm md:h-9";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Yeni destek talebi</DialogTitle><DialogDescription>Sorununuzu kısaca anlatın; ekibimiz yanıtlasın.</DialogDescription></DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2"><Label htmlFor="ts">Konu</Label><Input id="ts" value={form.subject} aria-invalid={!!errs.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Örn. E-posta gönderemiyorum" />{errs.subject && <p className="text-xs text-rose-600 dark:text-rose-300" role="alert">{errs.subject}</p>}</div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2"><Label htmlFor="td">Bölüm</Label><select id="td" className={sel} value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>{Object.entries(DEPTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="grid gap-2"><Label htmlFor="tp">Öncelik</Label><select id="tp" className={sel} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{Object.entries(PRIOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          </div>
          <div className="grid gap-2"><Label htmlFor="tm">Mesaj</Label><Textarea id="tm" rows={5} value={form.message} aria-invalid={!!errs.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />{errs.message && <p className="text-xs text-rose-600 dark:text-rose-300" role="alert">{errs.message}</p>}</div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Vazgeç</Button><Button disabled={busy} onClick={submit}>{busy ? "Gönderiliyor…" : "Talebi aç"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TicketList({ onExpired }: { onExpired: () => void }) {
  const { data, error, loading, reload } = useLoad<any>("tickets", onExpired);
  const [st, setSt] = useUrlState("durum", "hepsi");
  const [dlg, setDlg] = useState(false);
  const all: any[] = data?.tickets || [];
  const rows = st === "hepsi" ? all : all.filter((t) => t.status === st);
  return (
    <div>
      <DataTable rows={data ? rows : null} loading={loading} error={error && !data ? error : ""} retry={reload} rowKey={(t: any) => t.id} rowHref={(t: any) => "#/panel/tickets/" + t.id}
        searchText={(t: any) => "#" + t.id + " " + t.subject + " " + (DEPTS[t.department] || "")} searchPlaceholder="Konu ara" pageSize={10}
        activeFilters={st !== "hepsi" ? [{ label: "Durum: " + (STAT[st] || st), clear: () => setSt("hepsi") }] : []}
        filters={
          <select value={st} onChange={(e) => setSt(e.target.value)} aria-label="Durum filtresi" className="h-11 rounded-md border bg-card px-3 text-sm md:h-9">
            <option value="hepsi">Tüm durumlar</option>
            {Object.entries(STAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        }
        toolbar={<Button onClick={() => setDlg(true)}><Plus className="size-4" /> Yeni talep</Button>}
        empty={{ title: "Henüz destek talebiniz yok", text: "Bir sorun yaşarsanız yeni talep açın; ekibimiz yanıtlasın.", action: <Button onClick={() => setDlg(true)}><Plus className="size-4" /> Yeni talep</Button> }}
        columns={[
          { key: "n", header: "No", cell: (t: any) => <a href={"#/panel/tickets/" + t.id} className={link}>#{t.id}</a> },
          { key: "s", header: "Konu", cell: (t: any) => <span className="font-semibold">{t.subject}</span> },
          { key: "d", header: "Bölüm", hideOnMobile: true, cell: (t: any) => DEPTS[t.department] || t.department },
          { key: "p", header: "Öncelik", hideOnMobile: true, cell: (t: any) => PRIOS[t.priority] || t.priority },
          { key: "u", header: "Güncelleme", hideOnMobile: true, cell: (t: any) => fmtDate(t.updated_at) },
          { key: "t", header: "Durum", cell: (t: any) => <StatusBadge status={t.status} /> },
        ]} />
      <NewTicket open={dlg} onOpenChange={setDlg} onExpired={onExpired} />
    </div>
  );
}

function TicketPage({ id, onExpired }: { id: string; onExpired: () => void }) {
  const { data, error, loading, reload } = useLoad<any>("tickets?id=" + id, onExpired);
  const [tabQ, setTab] = useUrlState("tab", "yazisma");
  const tab = TABS.includes(tabQ) ? tabQ : "yazisma";
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const act = async (body: any) => {
    setBusy(true);
    try { await api("tickets?id=" + id, "PUT", body); setMsg(""); setClosing(false); reload(); toast.success(body.action === "close" ? "Talep kapatıldı." : "Yanıt gönderildi."); }
    catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); }
    finally { setBusy(false); }
  };
  if (loading && !data) return <div className="grid gap-3"><Skeleton className="h-10 w-64" /><Skeleton className="h-24 w-full" /><Skeleton className="h-48 w-full" /></div>;
  if (error && !data) {
    if (/bulunamad/i.test(error)) return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
        <LifeBuoy className="size-10 text-muted-foreground" />
        <h2 className="text-xl font-extrabold">Talep bulunamadı</h2>
        <p className="text-sm text-muted-foreground">Bu numaraya ait bir destek talebiniz yok.</p>
        <a href="#/panel/destek"><Button variant="outline">Taleplerime dön</Button></a>
      </div>
    );
    return <ErrorBox message={error} retry={reload} />;
  }
  const t = data.ticket;
  const replies: any[] = data.replies || [];
  const rows: [string, React.ReactNode][] = [["Talep no", "#" + t.id], ["Bölüm", DEPTS[t.department] || t.department], ["Öncelik", PRIOS[t.priority] || t.priority], ["Durum", <StatusBadge key="s" status={t.status} />], ["Açılış", fmtDate(t.created_at)], ["Son güncelleme", fmtDate(t.updated_at)]];
  const reply = () => {
    if (msg.trim().length < 2) { setErr("Mesajınızı yazın."); return; }
    act({ action: "reply", message: msg });
  };
  return (
    <div className="grid gap-5">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href="#/panel/destek">Destek</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>Talep #{t.id}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h2 className="break-words text-2xl font-extrabold">{t.subject}</h2><StatusBadge status={t.status} /></div>
          <p className="mt-1 text-sm text-muted-foreground">#{t.id} · {DEPTS[t.department] || t.department} · {PRIOS[t.priority] || t.priority} öncelik</p>
        </div>
        {t.status !== "kapali" && <Button variant="outline" onClick={() => setClosing(true)}>Talebi kapat</Button>}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="yazisma">Yazışma ({replies.length})</TabsTrigger>
          <TabsTrigger value="ayrinti">Ayrıntılar</TabsTrigger>
        </TabsList>
        <TabsContent value="yazisma" className="mt-4 grid gap-4">
          <div className="grid gap-3">
            {replies.map((r) => (
              <div key={r.id} className={"max-w-[90%] rounded-2xl p-4 " + (r.is_staff ? "ml-auto bg-primary text-primary-foreground" : "border bg-card")}>
                <p className="text-xs font-bold opacity-80">{r.is_staff ? "Destek · " : ""}{r.author} · {fmtDate(r.created_at)}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">{r.message}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <Label htmlFor="reply">Yanıt yaz</Label>
            <Textarea id="reply" className="mt-2" rows={4} value={msg} aria-invalid={!!err} onChange={(e) => { setMsg(e.target.value); setErr(""); }} placeholder={t.status === "kapali" ? "Yanıt yazarsanız talep yeniden açılır." : "Mesajınız…"} />
            {err && <p className="mt-1 text-xs text-rose-600 dark:text-rose-300" role="alert">{err}</p>}
            <Button className="mt-3" disabled={busy} onClick={reply}><Send className="size-4" /> Gönder</Button>
          </div>
        </TabsContent>
        <TabsContent value="ayrinti" className="mt-4">
          <dl className="divide-y rounded-2xl border bg-card px-5">
            {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5 text-sm sm:grid-cols-[11rem_1fr]"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
          </dl>
        </TabsContent>
      </Tabs>

      <AlertDialog open={closing} onOpenChange={setClosing}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Talep kapatılsın mı?</AlertDialogTitle><AlertDialogDescription>Daha sonra yanıt yazarsanız talep yeniden açılır.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); act({ action: "close" }); }}>Evet, kapat</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function ClientTickets({ route, onExpired }: { route: string; onExpired: () => void }) {
  const id = (route.match(/^\/panel\/tickets\/([^/?]+)/) || [])[1];
  return id ? <TicketPage id={id} onExpired={onExpired} /> : <TicketList onExpired={onExpired} />;
}
