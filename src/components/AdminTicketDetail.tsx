import { useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { api, fmtDate } from "./api";
import { useLoad, StatusBadge } from "./common";
import type { P } from "./AdminShared";
import { Crumbs, RecordState, Rows, linkCls } from "./AdminRecord";
import { DEPTS, PRIOS } from "./AdminTickets";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";

const TABS = ["yazisma", "ayrintilar"];

export function AdminTicketDetail({ id, onExpired }: P & { id: string }) {
  const { data, error, loading, reload } = useLoad<any>("tickets?id=" + encodeURIComponent(id), onExpired);
  const [tabQ, setTab] = useUrlState("tab", "yazisma");
  const tab = TABS.includes(tabQ) ? tabQ : "yazisma";
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [askClose, setAskClose] = useState(false);

  const st = RecordState({ loading, error, data, retry: reload, what: "Destek talebi", listHref: "destek", listLabel: "Destek" });
  if (st) return st;
  if (!data) return null;
  const t = data.ticket, replies: any[] = data.replies || [];

  const act = async (body: any) => {
    setBusy(true);
    try {
      await api("tickets?id=" + t.id, "PUT", body);
      setMsg("");
      toast.success(body.action === "close" ? "Talep kapatıldı." : "Yanıt gönderildi.");
      reload();
    } catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); }
    setBusy(false);
  };

  return (
    <div className="grid gap-5">
      <Crumbs list="Destek" listHref="destek" current={"Talep #" + t.id} />
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">{t.subject}</h2><StatusBadge status={t.status} /></div>
          <p className="text-sm text-muted-foreground">Talep #{t.id} · <a href={adminLink.customer(t.user_id)} className={linkCls}>{t.user_name}</a> · {DEPTS[t.department] || t.department} · {PRIOS[t.priority] || t.priority} öncelik</p>
        </div>
        {t.status !== "kapali" && <Button variant="outline" disabled={busy} onClick={() => setAskClose(true)}>Talebi kapat</Button>}
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="yazisma">Yazışma ({replies.length})</TabsTrigger>
          <TabsTrigger value="ayrintilar">Ayrıntılar</TabsTrigger>
        </TabsList>
        <TabsContent value="yazisma" className="mt-4 grid gap-4">
          <div className="grid gap-3">
            {replies.map((r) => (
              <div key={r.id} className={"max-w-[90%] rounded-2xl p-4 sm:max-w-[80%] " + (r.is_staff ? "ml-auto bg-primary text-primary-foreground" : "border bg-card")}>
                <p className="text-xs font-bold opacity-80">{r.is_staff ? "Destek · " : ""}{r.author} · {fmtDate(r.created_at)}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm">{r.message}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <Label htmlFor="reply">Yanıt yaz</Label>
            <Textarea id="reply" className="mt-2" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={t.status === "kapali" ? "Yanıt yazarsanız talep yeniden açılır." : "Mesajınız…"} />
            <Button className="mt-3" disabled={busy || msg.trim().length < 2} onClick={() => act({ action: "reply", message: msg })}><Send className="size-4" /> Gönder</Button>
          </div>
        </TabsContent>
        <TabsContent value="ayrintilar" className="mt-4">
          <Rows rows={[
            ["Talep no", "#" + t.id],
            ["Müşteri", <a key="c" href={adminLink.customer(t.user_id)} className={linkCls}>{t.user_name}</a>],
            ["Bölüm", DEPTS[t.department] || t.department],
            ["Öncelik", PRIOS[t.priority] || t.priority],
            ["Durum", <StatusBadge key="s" status={t.status} />],
            ["Açılış", fmtDate(t.created_at)],
            ["Son güncelleme", fmtDate(t.updated_at)],
            ["Mesaj sayısı", String(replies.length)],
          ]} />
        </TabsContent>
      </Tabs>

      <AlertDialog open={askClose} onOpenChange={setAskClose}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Talep kapatılsın mı?</AlertDialogTitle><AlertDialogDescription>Müşteri yeniden yanıt yazarsa talep tekrar açılır.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Vazgeç</AlertDialogCancel><AlertDialogAction onClick={() => { setAskClose(false); act({ action: "close" }); }}>Evet, kapat</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
