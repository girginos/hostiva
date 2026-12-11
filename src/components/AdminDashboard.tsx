import { Activity, CreditCard, LifeBuoy, Users, Wallet } from "lucide-react";
import { fmtDate, money } from "./api";
import { useLoad, Loading, ErrorBox, PanelBadge, StatusBadge, StatCard } from "./common";
import type { P } from "./AdminShared";
import { AdminAlerts } from "./AdminAlerts";

function Bars({ data }: { data: { month: string; total: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.total));
  const colors = ["#7c3aed", "#a855f7", "#d946ef", "#ec4899", "#f97316", "#f59e0b"];
  return (
    <svg viewBox="0 0 600 240" className="w-full" role="img" aria-label="Son altı ayın tahsilat grafiği">
      <line x1="0" y1="200" x2="600" y2="200" stroke="currentColor" strokeOpacity="0.2" />
      {data.map((d, i) => {
        const h = (d.total / max) * 160;
        const x = 20 + i * 98;
        return (
          <g key={d.month}>
            <rect x={x} y={200 - h} width="62" height={Math.max(h, 2)} rx="10" fill={colors[i % 6]} />
            <text x={x + 31} y="222" textAnchor="middle" fontSize="13" fill="currentColor" opacity="0.7">{d.month.slice(5)}/{d.month.slice(2, 4)}</text>
            <text x={x + 31} y={192 - h} textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">{d.total ? Math.round(d.total).toLocaleString("tr-TR") : ""}</text>
          </g>
        );
      })}
    </svg>
  );
}

function MonthSummary({ onExpired }: P) {
  const { data: d } = useLoad<any>("admin-reports?period=bu-ay", onExpired);
  if (!d) return null;
  const items: [string, string, string][] = [
    ["Tahsil edilen", money(d.collected), `${d.paid_count} fatura`],
    ["KDV", money(d.tax), "tahsilata dahil"],
    ["İade", money(d.refunded), "bu ay kaydedilen"],
    ["Geciken", money(d.overdue), `${d.overdue_count} fatura`],
    ["Yeni sipariş", String(d.new_orders), "bu ay"],
  ];
  return (
    <div className="rounded-2xl border bg-gradient-to-br from-violet-500/10 to-fuchsia-500/10 p-6">
      <div className="flex items-center justify-between gap-3"><p className="font-bold">Bu ayın özeti</p><span className="text-xs text-muted-foreground">Ayrıntı için Raporlar</span></div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3 xl:grid-cols-5">
        {items.map(([l, v, s]) => <div key={l}><p className="text-sm text-muted-foreground">{l}</p><p className="text-xl font-extrabold">{v}</p><p className="text-xs text-muted-foreground">{s}</p></div>)}
      </div>
    </div>
  );
}

export function AdminDashboard({ onExpired }: P) {
  const { data, error, loading, reload } = useLoad<any>("admin-stats", onExpired);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return null;
  const st = data.services || {};
  const totalS = Math.max(1, (st.aktif || 0) + (st.beklemede || 0) + (st.askida || 0) + (st.feshedildi || 0));
  return (
    <div className="grid gap-6">
      <AdminAlerts alerts={data.alerts} reload={reload} onExpired={onExpired} />
      <MonthSummary onExpired={onExpired} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Aylık yinelenen gelir" value={money(data.mrr)} icon={<Wallet className="size-5" />} tone="bg-violet-500/15 text-violet-600 dark:text-violet-300" />
        <StatCard label="Bekleyen tahsilat" value={money(data.unpaid_total)} icon={<CreditCard className="size-5" />} tone="bg-rose-500/15 text-rose-600 dark:text-rose-300" />
        <StatCard label="Müşteri" value={data.clients} icon={<Users className="size-5" />} tone="bg-sky-500/15 text-sky-600 dark:text-sky-300" />
        <StatCard label="Açık talep" value={data.open_tickets} icon={<LifeBuoy className="size-5" />} tone="bg-amber-500/15 text-amber-600 dark:text-amber-300" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="rounded-2xl border bg-card p-6"><p className="font-bold">Tahsilat (son 6 ay, ₺)</p>{(data.revenue || []).every((r: any) => !r.total) && <p className="mt-1 text-sm text-muted-foreground">Bu dönemde tahsil edilen fatura yok.</p>}<div className="mt-4"><Bars data={data.revenue || []} /></div></div>
        <div className="rounded-2xl border bg-card p-6">
          <p className="font-bold">Hizmet durumları</p>
          <div className="mt-5 grid gap-4">
            {([["aktif", "bg-emerald-500"], ["beklemede", "bg-amber-500"], ["askida", "bg-orange-500"], ["feshedildi", "bg-slate-400"]] as const).map(([k, c]) => (
              <div key={k}>
                <div className="flex items-center justify-between text-sm"><StatusBadge status={k} /><span className="font-bold">{st[k] || 0}</span></div>
                <div className="mt-2 h-2 rounded-full bg-muted"><div className={"h-2 rounded-full " + c} style={{ width: ((st[k] || 0) / totalS) * 100 + "%" }} /></div>
              </div>
            ))}
          </div>
          <p className="mt-5 text-sm text-muted-foreground">{data.products} paket · {data.servers} sunucu</p>
        </div>
      </div>
      <div className="rounded-2xl border bg-card p-6">
        <p className="flex items-center gap-2 font-bold"><Activity className="size-5 text-primary" /> Son modül işlemleri</p>
        {(data.logs || []).length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Henüz modül işlemi yapılmadı.</p> : (data.logs || []).map((l: any) => (
          <div key={l.id} className="grid gap-1 border-b py-3 text-sm last:border-0 md:grid-cols-[7rem_8rem_1fr_9rem] md:gap-3">
            <code className="font-bold text-primary">{l.action}</code><PanelBadge panel={l.panel} /><span className="text-muted-foreground">{l.call} · {l.result}</span><span className="md:text-right text-muted-foreground">{fmtDate(l.created_at)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
