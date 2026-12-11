import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { fmtDate, money, PANELS } from "./api";
import { useLoad } from "./common";
import { Opt } from "./AdminShared";

type Props = { s: any; busy: boolean; locked?: boolean; onExpired: () => void; run: (action: string, extra?: Record<string, unknown>) => void };

// Ayarlar sekmesi: sunucu seçimi, paket değiştirme, parola sıfırlama ve iptal talebi.
export default function ServiceActions({ s, busy, locked = false, onExpired, run }: Props) {
  const pb = busy || locked;
  const servers = useLoad<any>("servers", onExpired);
  const prods = useLoad<any>("products", onExpired);
  const [server, setServer] = useState(s.server_id ? String(s.server_id) : "");
  const [target, setTarget] = useState("");
  const pending = s.status === "beklemede";
  const live = s.status === "aktif" || s.status === "askida";
  const opts = (prods.data?.products || []).filter((x: any) => x.panel === s.panel && String(x.id) !== String(s.product_id));
  const tp = opts.find((x: any) => String(x.id) === target);
  const c = s.cancellation;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {pending && (
        <div className="grid content-start gap-2 rounded-2xl border bg-card p-5">
          <Label>Sunucu ({PANELS[s.panel]?.name || s.panel})</Label>
          <p className="text-xs text-muted-foreground">Hesap oluşturulurken kullanılacak sunucu. Boş bırakırsanız kapasiteye göre otomatik seçilir.</p>
          <Opt value={server || "none"} onChange={(v) => setServer(v === "none" ? "" : v)} items={[["none", "Otomatik / mevcut"], ...((servers.data?.servers || []).filter((x: any) => x.panel === s.panel).map((x: any) => [String(x.id), x.name + " (" + x.accounts + "/" + x.max_accounts + ")"]) as [string, string][])]} />
          <Button className="w-fit" disabled={pb} onClick={() => run("create", { server_id: server ? Number(server) : undefined })}>Bu sunucuda hesap oluştur</Button>
        </div>
      )}

      {(live || pending) && (
        <div className="grid content-start gap-2 rounded-2xl border bg-card p-5">
          <Label>Paketi değiştir {pending ? "(hesap açılmadan önce)" : "(yükseltme / düşürme)"}</Label>
          {prods.loading && !prods.data ? <p className="text-sm text-muted-foreground">Paketler yükleniyor…</p> : prods.error ? <p className="text-sm text-rose-600">{prods.error}</p> : opts.length === 0 ? <p className="text-sm text-muted-foreground">Aynı panelde başka aktif paket yok.</p> : (<>
            <Opt value={target || "none"} onChange={(v) => setTarget(v === "none" ? "" : v)} items={[["none", "Hedef paket seçin"], ...(opts.map((x: any) => [String(x.id), x.name + " · " + money(s.cycle === "yillik" ? x.price_yearly : x.price_monthly) + (s.cycle === "yillik" ? " / yıl" : " / ay")]) as [string, string][])]} />
            {tp && <p className="text-xs text-muted-foreground">Panelde plan adı: {tp.panel_plan || tp.name}. {pending ? "Panele işlem gitmez, yalnız hizmet kaydı değişir." : "Panelde paket değiştirilir."} Hizmet tutarı {money(s.cycle === "yillik" ? tp.price_yearly : tp.price_monthly)} olur; açık faturalar değişmez.</p>}
            {tp && !tp.panel_plan && <p className="rounded-lg bg-amber-500/15 p-2 text-xs font-semibold text-amber-700 dark:text-amber-300">Bu paket panel paketiyle eşleştirilmemiş; panele "{tp.name}" adı gider. Paketler bölümünden eşleştirin.</p>}
            <Button size="sm" className="w-fit" disabled={busy || !target || (locked && !pending)} onClick={() => run("package", { product_id: Number(target) })}>Paketi değiştir</Button>
          </>)}
        </div>
      )}

      {live && (
        <div className="grid content-start gap-2 rounded-2xl border bg-card p-5">
          <p className="font-bold">Panel parolası</p>
          <p className="text-sm text-muted-foreground">Yeni parola rastgele üretilir ve panele iletilir. Plesk hizmetlerinde bu bilgiler sistem kullanıcısına (FTP) aittir.</p>
          <Button variant="outline" className="w-fit" disabled={pb} onClick={() => run("password")}>Parolayı sıfırla</Button>
        </div>
      )}

      {c && (
        <div className="grid content-start gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm">
          <p className="font-bold">Müşteri iptal talebi · {c.type === "hemen" ? "Hemen" : "Dönem sonunda"} · {({ bekliyor: "Bekliyor", onaylandi: "Onaylandı, vadeyi bekliyor", fesih_bekliyor: "Fesih zamanı geldi" } as Record<string, string>)[c.status]}</p>
          <p className="text-muted-foreground">{fmtDate(c.created_at)} · {c.reason}</p>
          <div className="flex flex-wrap gap-2">
            {c.status === "bekliyor" && c.type === "donem_sonu" && <Button size="sm" disabled={busy} onClick={() => run("cancel_approve")}>Onayla (dönem sonunda feshet)</Button>}
            {c.status === "bekliyor" && c.type === "hemen" && <Button size="sm" variant="destructive" disabled={pb} onClick={() => run("cancel_approve")}>Onayla ve panelde sil</Button>}
            {c.status !== "bekliyor" && <Button size="sm" variant="destructive" disabled={pb} onClick={() => run("cancel_approve")}>Şimdi panelde sil</Button>}
            {c.status === "bekliyor" && <Button size="sm" variant="outline" disabled={busy} onClick={() => run("cancel_reject")}>Reddet</Button>}
          </div>
        </div>
      )}

      {s.status === "feshedildi" && !c && <p className="rounded-2xl border bg-card p-5 text-sm text-muted-foreground lg:col-span-2">Bu hizmet feshedildi; panel eylemi yapılamaz.</p>}
    </div>
  );
}
