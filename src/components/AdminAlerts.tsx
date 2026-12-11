import { useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, PauseCircle, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { api, fmtDate, money } from "./api";
import { ADMIN_BASE } from "./panel/adminNav";

const B = "#" + ADMIN_BASE;
const link = "font-semibold text-primary underline-offset-4 hover:underline";

function Group({ icon, title, count, tone, children, empty }: { icon: React.ReactNode; title: string; count: number; tone: string; children: React.ReactNode; empty: string }) {
  return (
    <div className="rounded-xl border bg-background p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-bold"><span className={"grid size-8 place-items-center rounded-lg " + tone}>{icon}</span>{title}</p>
        <Badge variant={count > 0 ? "destructive" : "secondary"}>{count}</Badge>
      </div>
      <div className="mt-3 grid gap-2 text-sm">{count === 0 ? <p className="flex items-center gap-1.5 text-muted-foreground"><CheckCircle2 className="size-4 text-emerald-500" />{empty}</p> : children}</div>
    </div>
  );
}

export function AdminAlerts({ alerts, reload, onExpired }: { alerts: any; reload: () => void; onExpired: () => void }) {
  const [busy, setBusy] = useState(false);
  const a = alerts || {};
  const run = async () => {
    setBusy(true);
    try {
      const r: any = await api("admin-billing", "POST", {});
      toast.success(`Faturalama çalıştı: ${r.created || 0} yeni fatura, ${r.suspended || 0} askı, ${r.resumed || 0} yeniden açılış.`);
      if ((r.errors || []).length) toast.error(r.errors[0]);
      reload();
    } catch (e: any) {
      if (e.status === 401) onExpired();
      toast.error(e.message);
    } finally { setBusy(false); }
  };
  return (
    <section className="rounded-2xl border bg-card p-5" aria-labelledby="uyarilar">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="uyarilar" className="font-bold">Vade ve askı uyarıları</h2>
          <p className="text-sm text-muted-foreground">Zamanlanmış görev olmadığı için faturalama bu düğmeyle veya pano açılınca çalışır.</p>
        </div>
        <Button onClick={run} disabled={busy} className="h-11 md:h-9"><Play className="size-4" />{busy ? "Çalışıyor…" : "Faturalamayı çalıştır"}</Button>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Group icon={<AlertTriangle className="size-4" />} tone="bg-rose-500/15 text-rose-600 dark:text-rose-300" title="Vadesi geçen faturalar" count={a.overdue_count || 0} empty="Vadesi geçen fatura yok.">
          {(a.overdue || []).map((i: any) => (
            <div key={i.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span><a className={link} href={B + "/faturalar/" + i.id}>{i.number}</a> · <a className="hover:underline" href={B + "/customers/" + i.user_id}>{i.user_name}</a></span>
              <span className="text-xs text-muted-foreground">{money(i.amount)} · vade {fmtDate(i.due_date)}{i.status === "bildirildi" ? " · ödeme bildirildi" : ""}</span>
            </div>
          ))}
          {a.overdue_count > 0 && <p className="text-xs font-semibold">Toplam {money(a.overdue_total)}{a.notified_count ? ` · ${a.notified_count} fatura onay bekliyor` : ""}</p>}
        </Group>
        <Group icon={<CalendarClock className="size-4" />} tone="bg-amber-500/15 text-amber-600 dark:text-amber-300" title="7 gün içinde vadesi dolacak" count={a.due_soon_count || 0} empty="Yaklaşan vade yok.">
          {(a.due_soon || []).map((s: any) => (
            <div key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span><a className={link} href={B + "/hizmetler/" + s.id}>{s.domain}</a> · <a className="hover:underline" href={B + "/customers/" + s.user_id}>{s.user_name}</a></span>
              <span className="text-xs text-muted-foreground">vade {fmtDate(s.next_due)}</span>
            </div>
          ))}
        </Group>
        <Group icon={<PauseCircle className="size-4" />} tone="bg-orange-500/15 text-orange-600 dark:text-orange-300" title="Askıdaki hizmetler" count={(a.suspended || []).length} empty="Askıda hizmet yok.">
          {(a.suspended || []).map((s: any) => (
            <div key={s.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span><a className={link} href={B + "/hizmetler/" + s.id}>{s.domain}</a> · <a className="hover:underline" href={B + "/musteriler/" + s.user_id}>{s.user_name}</a></span>
              <span className="text-xs text-muted-foreground">vade {fmtDate(s.next_due)}</span>
            </div>
          ))}
        </Group>
      </div>
    </section>
  );
}
