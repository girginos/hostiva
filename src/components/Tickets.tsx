import { useState } from "react";
import { ChevronLeft, Plus, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, fmtDate } from "./api";
import { useLoad, Loading, ErrorBox, Empty, StatusBadge } from "./common";

const DEPTS: Record<string, string> = { teknik: "Teknik destek", fatura: "Fatura", satis: "Satış" };
const PRIOS: Record<string, string> = { dusuk: "Düşük", orta: "Orta", yuksek: "Yüksek" };

function Thread({ id, admin, back, onExpired }: { id: any; admin: boolean; back: () => void; onExpired: () => void }) {
  const { data, error, loading, reload } = useLoad<any>("tickets?id=" + id, onExpired);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const act = async (body: any) => {
    setBusy(true);
    try { await api("tickets?id=" + id, "PUT", body); setMsg(""); reload(); toast.success(body.action === "close" ? "Talep kapatıldı." : "Yanıt gönderildi."); }
    catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); }
    finally { setBusy(false); }
  };
  return (
    <div>
      <button onClick={back} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-primary"><ChevronLeft className="size-4" /> Taleplere dön</button>
      {loading && !data ? <Loading /> : error ? <ErrorBox message={error} retry={reload} /> : data && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
            <div>
              <p className="text-xs text-muted-foreground">#{data.ticket.id} · {DEPTS[data.ticket.department] || data.ticket.department} · {PRIOS[data.ticket.priority] || data.ticket.priority} öncelik{admin ? " · " + data.ticket.user_name : ""}</p>
              <h2 className="mt-1 text-xl font-bold">{data.ticket.subject}</h2>
            </div>
            <div className="flex items-center gap-2"><StatusBadge status={data.ticket.status} />{data.ticket.status !== "kapali" && <Button size="sm" variant="outline" disabled={busy} onClick={() => act({ action: "close" })}>Kapat</Button>}</div>
          </div>
          <div className="grid gap-3">
            {(data.replies || []).map((r: any) => (
              <div key={r.id} className={"max-w-[85%] rounded-2xl p-4 " + (r.is_staff ? "ml-auto bg-primary text-primary-foreground" : "border bg-card")}>
                <p className="text-xs font-bold opacity-80">{r.is_staff ? "Destek · " : ""}{r.author} · {fmtDate(r.created_at)}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{r.message}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <Label htmlFor="reply">Yanıt yaz</Label>
            <Textarea id="reply" className="mt-2" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={data.ticket.status === "kapali" ? "Yanıt yazarsanız talep yeniden açılır." : "Mesajınız…"} />
            <Button className="mt-3" disabled={busy || msg.trim().length < 2} onClick={() => act({ action: "reply", message: msg })}><Send className="size-4" /> Gönder</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Tickets({ admin, onExpired }: { admin: boolean; onExpired: () => void }) {
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<any>(null);
  const [dlg, setDlg] = useState(false);
  const [form, setForm] = useState({ subject: "", department: "teknik", priority: "orta", message: "" });
  const [busy, setBusy] = useState(false);
  const { data, error, loading, reload } = useLoad<any>("tickets" + (status !== "all" ? "?status=" + status : ""), onExpired);

  if (open) return <Thread id={open} admin={admin} back={() => { setOpen(null); reload(); }} onExpired={onExpired} />;

  const list = (data?.tickets || []).filter((t: any) => (t.subject + " " + (t.user_name || "")).toLowerCase().includes(q.toLowerCase()));

  const create = async () => {
    setBusy(true);
    try { const r = await api("tickets", "POST", form); toast.success("Talebiniz açıldı."); setDlg(false); setForm({ subject: "", department: "teknik", priority: "orta", message: "" }); setOpen(r.ticket.id); }
    catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem_auto]">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Konu veya müşteri ara" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm durumlar</SelectItem><SelectItem value="acik">Açık</SelectItem><SelectItem value="yanitlandi">Yanıtlandı</SelectItem><SelectItem value="kapali">Kapalı</SelectItem>
          </SelectContent>
        </Select>
        {!admin && <Button onClick={() => setDlg(true)}><Plus className="size-4" /> Yeni talep</Button>}
      </div>
      {loading && !data ? <Loading /> : error ? <ErrorBox message={error} retry={reload} /> : list.length === 0 ? (
        <Empty title="Talep bulunamadı" text={admin ? "Bu filtrede destek talebi yok." : "Bir sorun yaşarsanız yeni talep açın; ekibimiz yanıtlasın."} />
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <div className="hidden grid-cols-[4rem_2fr_1fr_0.8fr_7rem_6.5rem] gap-3 border-b bg-muted px-5 py-3 text-xs font-bold uppercase text-muted-foreground md:grid">
            <span>No</span><span>Konu</span><span>Bölüm</span><span>Öncelik</span><span>Güncelleme</span><span>Durum</span>
          </div>
          {list.map((t: any) => (
            <button key={t.id} onClick={() => setOpen(t.id)} className="grid w-full gap-1 border-b px-5 py-3 text-left text-sm last:border-0 hover:bg-muted/60 md:grid-cols-[4rem_2fr_1fr_0.8fr_7rem_6.5rem] md:items-center md:gap-3">
              <span className="text-muted-foreground">#{t.id}</span>
              <span className="font-semibold">{t.subject}{admin && <a href={"#/manage-7lo5hxi5in/customers/" + t.user_id} onClick={(e) => e.stopPropagation()} className="block text-xs font-normal text-muted-foreground hover:text-primary hover:underline">{t.user_name}</a>}</span>
              <span>{DEPTS[t.department] || t.department}</span><span>{PRIOS[t.priority] || t.priority}</span>
              <span className="text-muted-foreground">{fmtDate(t.updated_at)}</span><StatusBadge status={t.status} />
            </button>
          ))}
        </div>
      )}
      <Dialog open={dlg} onOpenChange={setDlg}>
        <DialogContent>
          <DialogHeader><DialogTitle>Yeni destek talebi</DialogTitle></DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2"><Label>Konu</Label><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Örn. E-posta gönderemiyorum" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2"><Label>Bölüm</Label><Select value={form.department} onValueChange={(v) => setForm({ ...form, department: v })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(DEPTS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
              <div className="grid gap-2"><Label>Öncelik</Label><Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(PRIOS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
            </div>
            <div className="grid gap-2"><Label>Mesaj (en az 10 karakter)</Label><Textarea rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setDlg(false)}>Vazgeç</Button><Button disabled={busy} onClick={create}>{busy ? "Gönderiliyor…" : "Talebi aç"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
