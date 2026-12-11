import { CalendarClock, CreditCard, Plus, Receipt, Server, FileWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate, money } from "./api";
import { Empty, StatCard, StatusBadge } from "./common";

const go = (h: string) => { window.location.hash = h; };

function Block({ icon, title, href, more, children }: { icon: React.ReactNode; title: string; href: string; more: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-bold">{icon}{title}</h2>
        <a href={href} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">{more}</a>
      </div>
      {children}
    </section>
  );
}

export default function ClientHome({ services, invoices }: { services: any[]; invoices: any[] }) {
  const active = services.filter((s) => s.status === "aktif");
  const open = invoices.filter((i) => i.status === "odenmedi" || i.status === "bildirildi").sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)));
  const payable = invoices.filter((i) => i.status === "odenmedi").reduce((a, i) => a + Number(i.amount), 0);
  const waiting = open.filter((i) => i.status === "bildirildi").length;
  const upcoming = [...active].sort((a, b) => String(a.next_due).localeCompare(String(b.next_due))).slice(0, 5);

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Aktif hizmet" value={active.length} icon={<Server className="size-5" />} tone="bg-violet-500/15 text-violet-600 dark:text-violet-300" />
        <StatCard label={"Ödenecek tutar" + (waiting ? " · " + waiting + " onay bekliyor" : "")} value={money(payable)} icon={<CreditCard className="size-5" />} tone="bg-rose-500/15 text-rose-600 dark:text-rose-300" />
        <StatCard label="Açık fatura" value={open.length} icon={<FileWarning className="size-5" />} tone="bg-amber-500/15 text-amber-600 dark:text-amber-300" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Block icon={<Receipt className="size-5 text-primary" />} title="Yaklaşan faturalar" href="#/panel/faturalar" more="Tüm faturalar">
          {open.length === 0 ? <p className="py-4 text-sm text-muted-foreground">Ödenmemiş faturanız yok.</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Fatura</TableHead><TableHead className="hidden sm:table-cell">Vade</TableHead><TableHead className="text-right">Tutar</TableHead><TableHead>Durum</TableHead></TableRow></TableHeader>
              <TableBody>
                {open.slice(0, 5).map((i) => (
                  <TableRow key={i.id} className="cursor-pointer" onClick={() => go("#/panel/invoices/" + i.id)}>
                    <TableCell><a href={"#/panel/invoices/" + i.id} onClick={(e) => e.stopPropagation()} className="font-semibold text-primary hover:underline">{i.number}</a></TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">{fmtDate(i.due_date)}</TableCell>
                    <TableCell className="text-right font-semibold">{money(i.amount)}</TableCell>
                    <TableCell><StatusBadge status={i.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Block>

        <Block icon={<CalendarClock className="size-5 text-primary" />} title="Aktif hizmetler" href="#/panel/hizmetler" more="Tüm hizmetler">
          {upcoming.length === 0 ? (
            <Empty title="Aktif hizmetiniz yok" text="Bir hosting paketi seçerek başlayın." action={<Button onClick={() => go("#/paketler")}><Plus className="size-4" /> Paket seç</Button>} />
          ) : (
            <Table>
              <TableHeader><TableRow><TableHead>Alan adı</TableHead><TableHead className="hidden sm:table-cell">Yenileme</TableHead><TableHead className="text-right">Tutar</TableHead></TableRow></TableHeader>
              <TableBody>
                {upcoming.map((s) => (
                  <TableRow key={s.id} className="cursor-pointer" onClick={() => go("#/panel/services/" + s.id)}>
                    <TableCell><a href={"#/panel/services/" + s.id} onClick={(e) => e.stopPropagation()} className="font-semibold text-primary hover:underline">{s.domain}</a><span className="block text-xs text-muted-foreground">{s.product_name}</span></TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">{fmtDate(s.next_due)}</TableCell>
                    <TableCell className="text-right font-semibold">{money(s.recurring ?? s.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Block>
      </div>
    </div>
  );
}
