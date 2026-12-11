import { useState } from "react";
import { RefreshCw, ServerOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { api, fmtDate, money } from "./api";
import { useLoad, ErrorBox, StatusBadge, PanelBadge } from "./common";
import type { P } from "./AdminShared";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";
import { ADMIN_BASE } from "./panel/adminNav";
import ServiceActions from "./ServiceActions";

const TABS = ["genel", "kullanim", "faturalar", "islemler", "ayarlar"];
const link = "font-semibold text-primary hover:underline";
const STATUS_ACTIONS: Record<string, [string, string][]> = {
  beklemede: [["create", "Hesap oluştur"]],
  aktif: [["suspend", "Askıya al"]],
  askida: [["unsuspend", "Askıdan çıkar"]],
  feshedildi: [],
};
const ASK: Record<string, [string, string]> = {
  create: ["Hesap oluşturulsun mu?", "Hesap bağlı panelde gerçekten açılır. Parola rastgele üretilir ve yalnız panele iletilir."],
  suspend: ["Hizmet askıya alınsın mı?", "Hesap panelde askıya alınır; site ve e-posta erişimi durur."],
  unsuspend: ["Askıdan çıkarılsın mı?", "Hesap panelde yeniden açılır."],
  terminate: ["Hizmet feshedilsin mi?", "Hesap panelde silinir. Bu işlem geri alınamaz."],
  password: ["Parola sıfırlansın mı?", "Panel hesabına yeni bir parola atanır; eski parola geçersiz olur."],
  package: ["Paket değiştirilsin mi?", "Hizmetin paketi ve tutarı güncellenir; açık faturalar değişmez."],
  cancel_approve: ["İptal talebi onaylansın mı?", "Talep türüne göre hizmet dönem sonunda ya da hemen panelde silinir."],
};
const ACTION_NAME: Record<string, string> = { create: "Hesap oluşturma", suspend: "Askıya alma", unsuspend: "Askıdan çıkarma", terminate: "Fesih", password: "Parola sıfırlama", usage: "Kullanım okuma", package: "Paket değişikliği", cancel: "İptal talebi" };

function fmtMB(n: number) { return n >= 1024 ? (n / 1024).toFixed(2) + " GB" : Math.round(n) + " MB"; }

function Meter({ label, used, limitMB, read }: { label: string; used: number; limitMB: number | null; read: boolean }) {
  const pct = limitMB && read ? Math.min(100, Math.round((used / limitMB) * 100)) : 0;
  return (
    <div className="rounded-2xl border bg-card p-5">
      <div className="flex items-baseline justify-between gap-2"><p className="font-bold">{label}</p><p className="text-sm text-muted-foreground">{read ? fmtMB(used) + (limitMB ? " / " + fmtMB(limitMB) : " · sınırsız") : "Henüz okunmadı"}</p></div>
      <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label + " kullanımı"}><div className={"h-full rounded-full " + (pct >= 90 ? "bg-rose-500" : "bg-primary")} style={{ width: pct + "%" }} /></div>
      <p className="mt-1 text-xs text-muted-foreground">{read && limitMB ? "%" + pct + " kullanıldı" : read ? "Sınır tanımlı değil" : "Yenile ile panelden okuyun"}</p>
    </div>
  );
}

export function AdminServiceDetail({ id, onExpired }: P & { id: string }) {
  const { data, error, loading, reload } = useLoad<any>("admin-services?id=" + encodeURIComponent(id), onExpired);
  const mods = useLoad<any>("modules", onExpired);
  const [tabQ, setTab] = useUrlState("tab", "genel");
  const tab = TABS.includes(tabQ) ? tabQ : "genel";
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<{ action: string; extra?: Record<string, unknown> } | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  if (loading && !data) return <div className="grid gap-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-24 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (error && !data) {
    if (/bulunamad/i.test(error)) return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
        <ServerOff className="size-10 text-muted-foreground" />
        <h2 className="text-xl font-extrabold">Hizmet bulunamadı</h2>
        <p className="text-sm text-muted-foreground">Bu numaraya ait bir hizmet yok ya da silinmiş olabilir.</p>
        <a href={"#" + ADMIN_BASE + "/hizmetler"}><Button variant="outline">Hizmet listesine dön</Button></a>
      </div>
    );
    return <ErrorBox message={error} retry={reload} />;
  }
  if (!data) return null;
  const s = data.service, invs: any[] = data.invoices || [], logs: any[] = data.logs || [];
  const read = !!s.usage_at;
  const mod = (mods.data?.modules || []).find((m: any) => m.kind === s.panel);
  const locked = !!mod && !mod.enabled;
  const canUsage = (s.status === "aktif" || s.status === "askida") && !locked;

  const exec = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true); setNote(null);
    try {
      const r: any = await api("admin-services?id=" + s.id, "PUT", { action, ...extra });
      toast.success(r?.message || "İşlem tamamlandı.");
      setNote({ ok: true, text: r?.message || "İşlem tamamlandı." });
      reload();
    } catch (e: any) {
      if (e.status === 401) onExpired();
      setNote({ ok: false, text: e.message });
    }
    setBusy(false);
  };
  const run = (action: string, extra?: Record<string, unknown>) => { if (ASK[action]) setAsk({ action, extra }); else exec(action, extra); };
  const confirm = () => { const a = ask; setAsk(null); if (a) exec(a.action, a.extra); };

  return (
    <div className="grid gap-5">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href={"#" + ADMIN_BASE + "/hizmetler"}>Hizmetler</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>{s.domain}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">{s.domain}</h2><PanelBadge panel={s.panel} /><StatusBadge status={s.status} /></div>
          <p className="text-sm text-muted-foreground">Hizmet no #{s.id} · <a href={adminLink.customer(s.user_id)} className={link}>{s.client_name}</a> · {s.product_name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(STATUS_ACTIONS[s.status] || []).map(([a, l]) => <Button key={a} disabled={busy || locked} title={locked ? "Panel modülü kapalı" : undefined} onClick={() => run(a)}>{l}</Button>)}
          {s.status !== "feshedildi" && <Button variant="destructive" disabled={busy || locked} title={locked ? "Panel modülü kapalı" : undefined} onClick={() => run("terminate")}>Feshet</Button>}
        </div>
      </div>
      {locked && <p role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm font-semibold text-amber-800 dark:text-amber-200">{mod.name} modülü kapalı: panele giden işlemler (hesap açma, askı, fesih, parola, kullanım okuma) kilitli. <a href={"#" + ADMIN_BASE + "/moduller"} className="underline">Modüller sayfasından açın</a>.</p>}
      {note && <p role="status" className={"rounded-xl border p-3 text-sm font-semibold " + (note.ok ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300")}>{note.text}</p>}

      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto"><TabsList>
          <TabsTrigger value="genel">Genel bakış</TabsTrigger>
          <TabsTrigger value="kullanim">Kaynak kullanımı</TabsTrigger>
          <TabsTrigger value="faturalar">Faturalar{invs.length ? " (" + invs.length + ")" : ""}</TabsTrigger>
          <TabsTrigger value="islemler">Panel işlemleri{logs.length ? " (" + logs.length + ")" : ""}</TabsTrigger>
          <TabsTrigger value="ayarlar">Ayarlar</TabsTrigger>
        </TabsList></div>

        <TabsContent value="genel" className="mt-4 grid gap-4 lg:grid-cols-2">
          <dl className="rounded-2xl border bg-card p-5 text-sm">
            {([
              ["Müşteri", <a key="c" href={adminLink.customer(s.user_id)} className={link}>{s.client_name}</a>],
              ["Paket", s.product_name],
              ["Panel planı", s.panel_plan || "Eşleştirilmedi"],
              ["Döngü", s.cycle === "yillik" ? "Yıllık" : "Aylık"],
              ["Kullanıcı adı", s.username || "—"],
              ["Sunucu", s.server_name || "Atanmadı"],
              ["Vade", fmtDate(s.next_due)],
              ["Oluşturulma", fmtDate(s.created_at)],
            ] as [string, React.ReactNode][]).map(([k, v]) => <div key={k} className="grid grid-cols-[8rem_1fr] border-b py-2 last:border-0"><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
          </dl>
          <div className="rounded-2xl border bg-card p-5 text-sm">
            <p className="font-bold">Tutar (KDV hariç)</p>
            <p className="mt-1 text-3xl font-extrabold">{money(s.recurring ?? s.amount)}<span className="text-sm font-medium text-muted-foreground"> / {s.cycle === "yillik" ? "yıl" : "ay"}</span></p>
            <div className="mt-3 grid gap-1">
              <div className="flex justify-between border-b py-1.5"><span className="text-muted-foreground">Paket</span><span className="font-semibold">{money(s.amount)}</span></div>
              {(s.addons || []).map((a: any, i: number) => <div key={i} className="flex justify-between border-b py-1.5"><span className="text-muted-foreground">{a.name}</span><span className="font-semibold">{money(a.amount)}</span></div>)}
              {(s.addons || []).length === 0 && <p className="py-1.5 text-muted-foreground">Bu hizmette eklenti yok.</p>}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="kullanim" className="mt-4 grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">Son okuma: {read ? fmtDate(s.usage_at) : "henüz okunmadı"}</p>
            <Button variant="outline" disabled={busy || !canUsage} onClick={() => run("usage")}><RefreshCw className={"size-4 " + (busy ? "animate-spin" : "")} /> Yenile</Button>
          </div>
          {!canUsage && <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">Kullanım yalnız aktif veya askıdaki hizmetlerde panelden okunur.</p>}
          <div className="grid gap-4 md:grid-cols-2">
            <Meter label="Disk" used={Number(s.disk_used_mb || 0)} limitMB={s.disk_gb ? Number(s.disk_gb) * 1024 : null} read={read} />
            <Meter label="Trafik (aylık)" used={Number(s.bandwidth_used_mb || 0)} limitMB={s.bandwidth_gb ? Number(s.bandwidth_gb) * 1024 : null} read={read} />
          </div>
          <p className="text-xs text-muted-foreground">Değerler panelin usage komutundan okunur ve hizmet kaydına yazılır. Paneller sayıları günde bir kez güncelleyebilir; Yenile anlık değer vermeyebilir.</p>
        </TabsContent>

        <TabsContent value="faturalar" className="mt-4">
          <DataTable rows={invs} param="i" rowKey={(i: any) => i.id} rowHref={(i: any) => adminLink.invoice(i.id)} searchText={(i: any) => i.number + " " + i.status} searchPlaceholder="Fatura no ara" pageSize={8} empty={{ title: "Fatura yok", text: "Bu hizmete kesilen faturalar burada listelenir." }} columns={[
            { key: "n", header: "Fatura no", cell: (i: any) => <a href={adminLink.invoice(i.id)} className={link}>{i.number}</a> },
            { key: "d", header: "Vade", hideOnMobile: true, cell: (i: any) => fmtDate(i.due_date) },
            { key: "a", header: "Tutar", align: "right", cell: (i: any) => money(i.amount) },
            { key: "s", header: "Durum", cell: (i: any) => <StatusBadge status={i.status} /> },
          ]} />
        </TabsContent>

        <TabsContent value="islemler" className="mt-4">
          <DataTable rows={logs} param="l" rowKey={(l: any) => l.id} searchText={(l: any) => (l.action || "") + " " + (l.result || "")} searchPlaceholder="İşlem ara" pageSize={10} empty={{ title: "İşlem kaydı yok", text: "Bu hizmette panele giden işlemler burada günlüklenir." }} columns={[
            { key: "t", header: "Tarih", cell: (l: any) => fmtDate(l.created_at) },
            { key: "a", header: "İşlem", cell: (l: any) => <span className="font-semibold">{ACTION_NAME[l.action] || l.action}</span> },
            { key: "c", header: "Komut", hideOnMobile: true, cell: (l: any) => <code className="text-xs">{l.call || "—"}</code> },
            { key: "r", header: "Sonuç", cell: (l: any) => <span className={String(l.result || "").startsWith("HATA") ? "font-semibold text-rose-600 dark:text-rose-300" : ""}>{(String(l.result || "").startsWith("HATA") ? "✕ " : "✓ ") + (l.result || "—")}</span> },
          ]} />
        </TabsContent>

        <TabsContent value="ayarlar" className="mt-4">
          <ServiceActions s={s} busy={busy} locked={locked} onExpired={onExpired} run={run} />
        </TabsContent>
      </Tabs>

      <AlertDialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ask ? ASK[ask.action]?.[0] : ""}</AlertDialogTitle>
            <AlertDialogDescription>{s.domain} · {ask ? ASK[ask.action]?.[1] : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={confirm}>Onayla</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
