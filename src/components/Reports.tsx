import { useState } from "react";
import { BadgeCheck, Clock, Download, Percent, Receipt, RotateCcw, TriangleAlert, TicketPercent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money, fmtDate, PANELS } from "./api";
import { useLoad, Loading, ErrorBox, StatCard, PanelBadge } from "./common";

const PERIODS: [string, string][] = [["bu-ay", "Bu ay"], ["gecen-ay", "Geçen ay"], ["90-gun", "Son 90 gün"], ["yil", "Bu yıl"]];
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

function MonthBars({ data }: { data: { month: string; total: number; gross?: number; refunded?: number }[] }) {
  const n = data.length;
  const w = 600;
  const step = w / n;
  const bw = step * 0.62;
  const max = Math.max(1, ...data.map((d) => d.total));
  return (
    <svg viewBox="0 0 600 260" className="w-full" role="img" aria-label="Aylık net tahsilat grafiği">
      <line x1="0" y1="200" x2="600" y2="200" stroke="currentColor" strokeOpacity="0.2" />
      {data.map((d, i) => {
        const h = (Math.max(0, d.total) / max) * 160;
        const x = i * step + (step - bw) / 2;
        return (
          <g key={d.month}>
            <rect x={x} y={200 - h} width={bw} height={Math.max(h, 2)} rx="8" fill={i % 2 ? "#d946ef" : "#7c3aed"} />
            <text x={x + bw / 2} y="220" textAnchor="middle" fontSize={n > 6 ? 11 : 13} fill="currentColor" opacity="0.7">{MONTHS[Number(d.month.slice(5)) - 1]}</text>
            {d.total !== 0 && <text x={x + bw / 2} y={192 - h} textAnchor="middle" fontSize={n > 6 ? 10 : 12} fontWeight="700" fill="currentColor">{Math.round(d.total).toLocaleString("tr-TR")}</text>}
            {(d.refunded || 0) > 0 && <text x={x + bw / 2} y="236" textAnchor="middle" fontSize={n > 6 ? 9 : 11} fill="#e11d48">{"−" + Math.round(d.refunded || 0).toLocaleString("tr-TR")}</text>}
            {(d.refunded || 0) > 0 && <text x={x + bw / 2} y="250" textAnchor="middle" fontSize={n > 6 ? 9 : 11} fill="currentColor" opacity="0.6">{"brüt " + Math.round(d.gross || 0).toLocaleString("tr-TR")}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function Share({ rows, label }: { rows: { key: string; node: React.ReactNode; total: number }[]; label: string }) {
  const sum = rows.reduce((a, r) => a + Math.max(0, r.total), 0) || 1;
  if (rows.length === 0) return <p className="mt-3 text-sm text-muted-foreground">Bu dönemde {label} yok.</p>;
  return (
    <div className="mt-4 grid gap-4">
      {rows.map((r) => (
        <div key={r.key}>
          <div className="grid grid-cols-[1fr_7rem] items-center gap-3 text-sm"><div className="min-w-0 truncate font-semibold">{r.node}</div><span className="text-right font-bold">{money(r.total)}</span></div>
          <div className="mt-1.5 h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500" style={{ width: (Math.max(0, r.total) / sum) * 100 + "%" }} /></div>
        </div>
      ))}
    </div>
  );
}

function csvCell(v: unknown) {
  const s = String(v ?? "");
  return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function exportCsv(d: any) {
  const head = ["Fatura no", "Müşteri", "Ödeme tarihi", "Ara toplam", "KDV", "Toplam", "İade", "İadenin KDV'si", "Net tahsilat", "Net KDV", "Durum"];
  const rows = (d.payments || []).map((p: any) => [p.number, p.client, p.paid_at, p.subtotal, p.tax, p.amount, p.refunded, p.refund_tax, p.net_amount, p.net_tax, p.status === "iade" ? "İade edildi" : "Ödendi"]);
  const sum = (k: string) => Math.round((d.payments || []).reduce((a: number, p: any) => a + Number(p[k] || 0), 0) * 100) / 100;
  const total = ["Toplam", "", "", sum("subtotal"), sum("tax"), sum("amount"), sum("refunded"), sum("refund_tax"), sum("net_amount"), sum("net_tax"), ""];
  const text = "\ufeff" + [head, ...rows, total].map((r: any[]) => r.map(csvCell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `tahsilat-${d.from}_${d.to}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function Reports({ onExpired }: { onExpired: () => void }) {
  const [period, setPeriod] = useState("bu-ay");
  const { data: d, error, loading, reload } = useLoad<any>("admin-reports?period=" + period, onExpired);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-xl border bg-card p-1" role="tablist" aria-label="Dönem">
          {PERIODS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={period === k} onClick={() => setPeriod(k)} className={"rounded-lg px-3.5 py-1.5 text-sm font-semibold " + (period === k ? "bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white" : "hover:bg-muted")}>{l}</button>
          ))}
        </div>
        <Button variant="outline" disabled={!d || (d.payments || []).length === 0} onClick={() => d && exportCsv(d)}><Download className="size-4" /> CSV indir</Button>
      </div>
      {loading && !d ? <Loading /> : error ? <ErrorBox message={error} retry={reload} /> : d && (
        <div className={"grid gap-6 " + (loading ? "opacity-60" : "")}>
          <p className="text-sm text-muted-foreground">{d.label}: {fmtDate(d.from)} – {fmtDate(d.to)} · {d.paid_count} ödenmiş fatura · {d.new_orders} yeni sipariş</p>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <StatCard label="Tahsil edilen" value={money(d.collected)} icon={<BadgeCheck className="size-5" />} tone="bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" />
            <StatCard label={`Bekleyen (${d.pending_count} fatura)`} value={money(d.pending)} icon={<Clock className="size-5" />} tone="bg-sky-500/15 text-sky-600 dark:text-sky-300" />
            <StatCard label={`Geciken (${d.overdue_count} fatura)`} value={money(d.overdue)} icon={<TriangleAlert className="size-5" />} tone="bg-rose-500/15 text-rose-600 dark:text-rose-300" />
            <StatCard label="İade edilen" value={money(d.refunded)} icon={<RotateCcw className="size-5" />} tone="bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300" />
            <StatCard label={`Brüt KDV (iadenin KDV'si: ${money(d.refund_tax)})`} value={money(d.tax)} icon={<Percent className="size-5" />} tone="bg-amber-500/15 text-amber-600 dark:text-amber-300" />
            <StatCard label="Net tahsilat (tahsilat − iade)" value={money(d.balance)} icon={<Receipt className="size-5" />} tone="bg-violet-500/15 text-violet-600 dark:text-violet-300" />
            <StatCard label="Net KDV (KDV − iade KDV'si)" value={money(d.net_tax)} icon={<Percent className="size-5" />} tone="bg-teal-500/15 text-teal-600 dark:text-teal-300" />
          </div>
          <p className="-mt-3 text-xs text-muted-foreground">Bekleyen ve geciken tutarlar dönemden bağımsız, şu anki ödenmemiş faturaları gösterir. Tutarlar KDV dahildir; iade gerçek para göndermez, yalnız kayıttır.</p>

          <div className="rounded-2xl border bg-card p-6"><p className="font-bold">Aylık tahsilat (₺)</p><div className="mt-4"><MonthBars data={d.chart || []} /></div></div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border bg-card p-6">
              <p className="font-bold">Pakete göre gelir</p>
              <Share label="gelir" rows={(d.by_product || []).map((r: any) => ({ key: r.name, total: r.total, node: <>{r.name} <span className="font-normal text-muted-foreground">· {r.count} fatura</span></> }))} />
            </div>
            <div className="rounded-2xl border bg-card p-6">
              <p className="font-bold">Panel türüne göre gelir</p>
              <Share label="gelir" rows={(d.by_panel || []).map((r: any) => ({ key: r.panel, total: r.total, node: PANELS[r.panel] ? <PanelBadge panel={r.panel} /> : "Diğer" }))} />
            </div>
          </div>

          <div className="rounded-2xl border bg-card p-6">
            <p className="flex items-center gap-2 font-bold"><TriangleAlert className="size-5 text-rose-500" /> Geciken faturalar</p>
            {(d.overdue_list || []).length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Geciken fatura yok.</p> : (
              <div className="mt-3 overflow-x-auto">
                <div className="min-w-[520px]">
                  <div className="grid grid-cols-[8rem_1fr_6rem_8rem] gap-3 border-b px-1 pb-2 text-xs font-bold uppercase text-muted-foreground"><span>Fatura</span><span>Müşteri</span><span className="text-right">Gecikme</span><span className="text-right">Tutar</span></div>
                  {d.overdue_list.map((o: any) => (
                    <div key={o.id} className="grid grid-cols-[8rem_1fr_6rem_8rem] items-center gap-3 border-b px-1 py-2.5 text-sm last:border-0">
                      <code className="font-bold text-primary">{o.number}</code><span className="truncate">{o.client}</span><span className="text-right font-semibold text-rose-600 dark:text-rose-300">{o.days} gün</span><span className="text-right font-bold">{money(o.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border bg-card p-6">
            <p className="flex items-center gap-2 font-bold"><TicketPercent className="size-5 text-primary" /> İndirim kodu kullanımı</p>
            {(d.coupons || []).length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Bu dönemde indirim kodu kullanılmadı.</p> : (
              <div className="mt-3">
                <div className="grid grid-cols-[1fr_6rem_8rem] gap-3 border-b px-1 pb-2 text-xs font-bold uppercase text-muted-foreground"><span>Kod</span><span className="text-right">Kullanım</span><span className="text-right">Verilen indirim</span></div>
                {d.coupons.map((c: any) => (
                  <div key={c.code} className="grid grid-cols-[1fr_6rem_8rem] items-center gap-3 border-b px-1 py-2.5 text-sm last:border-0">
                    <code className="font-bold text-primary">{c.code}</code><span className="text-right">{c.uses}</span><span className="text-right font-bold">{money(c.discount)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
