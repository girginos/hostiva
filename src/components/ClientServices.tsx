import { useState } from "react";
import { Copy, KeyRound, ExternalLink, LifeBuoy, ServerOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { api, fmtDate, money, PANELS } from "./api";
import { StatusBadge, PanelBadge, useLoad } from "./common";
import { DnsCard, UsageCard, PackageChange, CancelCard } from "./ClientServiceCards";
import DataTable from "./panel/DataTable";
import { useUrlState } from "./panel/useUrlState";

const ACTS: Record<string, string> = { create: "Hesap oluşturma", suspend: "Askıya alma", unsuspend: "Askıdan çıkarma", terminate: "Fesih", password: "Parola sıfırlama", package: "Paket eşitleme", "musteri-parola": "Parola sıfırlama", "musteri-giris": "Panele giriş", "otomatik-askiya": "Otomatik askıya alma", "otomatik-ac": "Otomatik açılış" };
const TABS = ["genel", "kullanim", "paket", "faturalar", "iptal"];

export function ServiceNotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-16 text-center">
      <ServerOff className="size-10 text-muted-foreground" />
      <h2 className="text-xl font-extrabold">Hizmet bulunamadı</h2>
      <p className="text-sm text-muted-foreground">Bu numaraya ait bir hizmetiniz yok.</p>
      <a href="#/panel/hizmetler"><Button variant="outline">Hizmetlerime dön</Button></a>
    </div>
  );
}

export function ServiceDetail({ s, invoices, onTicket, onExpired, reload }: { s: any; invoices: any[]; onTicket: () => void; onExpired: () => void; reload: () => void }) {
  const p = PANELS[s.panel];
  const [tabQ, setTab] = useUrlState("tab", "genel");
  const tab = TABS.includes(tabQ) ? tabQ : "genel";
  const [newPass, setNewPass] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logging, setLogging] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const isDA = s.panel === "directadmin";
  const mods = useLoad<any>("modules");
  const mod = (mods.data?.modules || []).find((m: any) => m.kind === s.panel);
  const locked = !!mod && !mod.enabled;
  const canLogin = s.status === "aktif" && !!s.username && (s.panel === "cpanel" || s.panel === "plesk");

  const reset = async () => {
    setBusy(true);
    try { const r = await api("my", "POST", { service_id: s.id }); setNewPass(r.password); setConfirm(false); setTab("genel"); toast.success("Parola sıfırlandı."); }
    catch (e: any) { if (e.status === 401) onExpired(); setConfirm(false); toast.error(e.message); }
    finally { setBusy(false); }
  };
  const login = async () => {
    setLogging(true);
    const w = window.open("", "_blank");
    try {
      const r = await api("my", "POST", { action: "login", service_id: s.id });
      if (w && r.url) { w.opener = null; w.location.href = r.url; toast.success("Panel yeni sekmede açılıyor."); }
      else { if (w) w.close(); if (r.url) window.open(r.url, "_blank"); else toast.error("Giriş adresi alınamadı."); }
    } catch (e: any) { if (w) w.close(); if (e.status === 401) onExpired(); toast.error(e.message); }
    finally { setLogging(false); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(newPass || ""); toast.success("Parola kopyalandı."); } catch { toast.error("Kopyalanamadı, parolayı elle seçin."); } };

  const oi = s.open_invoice, la = s.last_action;
  const rows: [string, React.ReactNode][] = [
    ["Paket", s.product_name], ["Ödeme döngüsü", s.cycle === "yillik" ? "Yıllık" : "Aylık"],
    ["Tutar (KDV hariç)", money(s.recurring ?? s.amount) + ((s.addons || []).length ? " · paket " + money(s.amount) + " + " + s.addons.map((a: any) => a.name + " " + money(a.amount)).join(" + ") : "")],
    ["Sonraki vade", fmtDate(s.next_due)], ["Panel türü", p?.name || "—"], ["Panel kullanıcı adı", s.username || "Hesap açılınca atanır"],
    ["Sunucu", s.server_name || s.hostname || "Atanmadı"], ["Sunucu adresi", s.hostname || "—"], ["Sunucu IP (DNS)", s.server_ip || "—"],
    ["Açık fatura", oi ? oi.number + " · " + money(oi.amount) + " · vade " + fmtDate(oi.due_date) : "Yok"],
    ["Son işlem", la ? (ACTS[la.action] || la.action) + (la.ok ? " · başarılı" : " · başarısız") + " · " + fmtDate(la.at) : "—"],
    ["Kayıt tarihi", fmtDate(s.created_at)],
  ];
  const limits = [["Disk", s.disk_gb != null ? s.disk_gb + " GB" : "—"], ["Trafik", s.bandwidth_gb != null ? s.bandwidth_gb + " GB" : "—"], ["Site", s.sites != null ? String(s.sites) : "—"], ["E-posta", s.emails != null ? String(s.emails) : "—"]];
  const hint = s.status === "beklemede" ? "Hesabınız ödeme onayından sonra açılır; panel girişi o zaman görünür." : s.status === "askida" ? "Hizmet askıda. Ödenmemiş faturanızı ödeyip destek talebi açın." : s.status !== "aktif" ? "Bu hizmet için panel erişimi yok." : "";

  return (
    <div className="grid gap-5">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href="#/panel/hizmetler">Hizmetlerim</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>{s.domain}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-card p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-extrabold">{s.domain}</h2><PanelBadge panel={s.panel} /><StatusBadge status={s.status} /></div>
          <p className="mt-1 text-sm text-muted-foreground">Hizmet no #{s.id} · {s.product_name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canLogin && <Button disabled={logging || locked} onClick={login}><ExternalLink className="size-4" /> {logging ? "Açılıyor…" : (p?.name || "Panel") + " paneline giriş"}</Button>}
          {isDA && s.status === "aktif" && s.username && <Button variant="outline" disabled={locked} onClick={() => setConfirm(true)}><KeyRound className="size-4" /> Parolayı sıfırla</Button>}
          <Button variant="outline" onClick={onTicket}><LifeBuoy className="size-4" /> Destek talebi</Button>
        </div>
      </div>
      {isDA && s.status === "aktif" && s.username && <p className="rounded-xl border bg-muted p-3 text-sm">DirectAdmin tek tıkla girişi desteklemez. Panel kullanıcı adınız: <b>{s.username}</b>. Parolanızı bilmiyorsanız "Parolayı sıfırla" ile yenisini alın.</p>}
      {locked && s.status === "aktif" && <p role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm font-semibold text-amber-800 dark:text-amber-200">{mod.name} paneli şu an bakımda: panele giriş ve parola sıfırlama geçici olarak kapalı. Gerekirse destek talebi açın.</p>}
      {hint && <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">{hint}</p>}

      <Tabs value={tab} onValueChange={setTab}>
        <div className="overflow-x-auto"><TabsList>
          <TabsTrigger value="genel">Genel bakış</TabsTrigger>
          <TabsTrigger value="kullanim">Kaynak kullanımı</TabsTrigger>
          <TabsTrigger value="paket">Paket ve DNS</TabsTrigger>
          <TabsTrigger value="faturalar">Faturalar{invoices.length ? " (" + invoices.length + ")" : ""}</TabsTrigger>
          <TabsTrigger value="iptal">İptal</TabsTrigger>
        </TabsList></div>

        <TabsContent value="genel" className="mt-4 grid gap-4">
          <div className="rounded-2xl border bg-card p-5">
            <dl className="grid gap-x-6 sm:grid-cols-2">
              {rows.map(([k, v]) => <div key={k} className="grid grid-cols-[9rem_1fr] gap-2 border-b py-2 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="min-w-0 break-words font-semibold">{v}</dd></div>)}
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {limits.map(([k, v]) => <div key={k} className="rounded-xl bg-muted p-3"><p className="text-xs text-muted-foreground">{k}</p><p className="text-lg font-extrabold">{v}</p></div>)}
            </div>
          </div>
          {s.status === "aktif" && s.username && !isDA && (
            <div className="rounded-2xl border bg-card p-5">
              <p className="font-bold">Panel parolası</p>
              <p className="mt-1 text-sm text-muted-foreground">Tek tıkla girişte parola gerekmez. FTP veya doğrudan panel girişi için yeni parola üretebilirsiniz.</p>
              <Button className="mt-3" variant="outline" onClick={() => setConfirm(true)}><KeyRound className="size-4" /> Panel parolasını sıfırla</Button>
            </div>
          )}
          {newPass && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-sm">
              <p className="font-semibold">Yeni panel parolanız ({s.username})</p>
              <div className="mt-2 flex flex-wrap items-center gap-2"><code className="break-all rounded-lg bg-card px-3 py-2 text-base font-bold">{newPass}</code><Button size="sm" variant="outline" onClick={copy}><Copy className="size-4" /> Kopyala</Button></div>
              <p className="mt-2 text-muted-foreground">Bu parola bir daha gösterilmez; şimdi güvenli bir yere kaydedin.</p>
              {s.panel === "plesk" && <p className="mt-2 text-muted-foreground">Plesk'te bu kullanıcı adı ve parola, aboneliğinizin sistem kullanıcısına (FTP ve dosya erişimi) aittir. Panele girmek için "paneline giriş" düğmesini kullanın.</p>}
              <Button size="sm" variant="ghost" className="mt-2" onClick={() => setNewPass(null)}>Parolayı sakladım, gizle</Button>
            </div>
          )}
        </TabsContent>

        <TabsContent value="kullanim" className="mt-4 grid gap-3">
          {(s.status === "aktif" || s.status === "askida") ? <UsageCard s={s} onExpired={onExpired} /> : <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">Kaynak kullanımı yalnız aktif veya askıdaki hizmetlerde panelden okunur.</p>}
          <p className="text-xs text-muted-foreground">Değerler kontrol panelinden okunur ve hizmet kaydınıza yazılır. Paneller sayıları günde bir kez güncelleyebilir; Yenile anlık değer vermeyebilir.</p>
        </TabsContent>

        <TabsContent value="paket" className="mt-4 grid gap-4">
          {(s.status === "aktif" || s.status === "askida") ? <PackageChange s={s} onExpired={onExpired} onTicket={onTicket} /> : <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">Paket değişikliği yalnız aktif veya askıdaki hizmetlerde yapılır.</p>}
          <DnsCard s={s} />
        </TabsContent>

        <TabsContent value="faturalar" className="mt-4">
          <DataTable rows={invoices} param="i" rowKey={(i: any) => i.id} rowHref={(i: any) => "#/panel/invoices/" + i.id} searchText={(i: any) => i.number + " " + i.status} searchPlaceholder="Fatura no ara" pageSize={8} empty={{ title: "Fatura yok", text: "Bu hizmete kesilen faturalar burada listelenir." }} columns={[
            { key: "n", header: "Fatura no", cell: (i: any) => <a href={"#/panel/invoices/" + i.id} className="font-semibold text-primary hover:underline">{i.number}</a> },
            { key: "d", header: "Vade", hideOnMobile: true, cell: (i: any) => fmtDate(i.due_date) },
            { key: "a", header: "Tutar", align: "right", cell: (i: any) => money(i.amount) },
            { key: "s", header: "Durum", cell: (i: any) => <StatusBadge status={i.status} /> },
          ]} />
        </TabsContent>

        <TabsContent value="iptal" className="mt-4">
          {(s.status === "aktif" || s.status === "askida" || s.cancellation) ? <CancelCard s={s} reload={reload} onExpired={onExpired} /> : <p className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">Bu hizmet için iptal talebi açılamaz.</p>}
        </TabsContent>
      </Tabs>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Yeni bir parola üretilsin mi?</AlertDialogTitle>
            <AlertDialogDescription>{s.domain} · Eski parola geçersiz olur. Yeni parola yalnız bir kez gösterilir.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); reset(); }}>{busy ? "Sıfırlanıyor…" : "Evet, sıfırla"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
