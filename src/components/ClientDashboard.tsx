import { motion } from "motion/react";
import { Plus, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import ClientTickets from "./ClientTickets";
import ClientOrders from "./ClientOrders";
import { fmtDate, money } from "./api";
import { useLoad, Loading, ErrorBox, StatusBadge } from "./common";
import ClientHome from "./ClientHome";
import ClientNewService from "./ClientNewService";
import ClientAccount from "./ClientAccount";
import { ServiceDetail, ServiceNotFound } from "./ClientServices";
import DataTable from "./panel/DataTable";
import { CLIENT_NAV } from "./panel/clientNav";
import { InvoiceList, InvoicePage, InvoiceNotFound, invoiceAlerts } from "./ClientInvoices";

const TITLES: Record<string, string> = Object.fromEntries(CLIENT_NAV.flatMap((g) => g.items.map((i) => [i.k, i.label])));

export default function Dashboard({ tab, route, user, onLogout, onExpired }: { tab: string; route: string; user: any; onLogout: () => void; onExpired: () => void }) {
  const svcId = (route.match(/^\/panel\/services\/([^/?]+)/) || [])[1];
  const invId = (route.match(/^\/panel\/invoices\/([^/?]+)/) || [])[1];
  const { data, error, loading, reload } = useLoad<any>("my", onExpired);
  const services: any[] = data?.services || [];
  const invoices: any[] = data?.invoices || [];
  const alerts = invoiceAlerts(invoices, services, Number(data?.suspend_days) || 5);
  const toTicket = () => { window.location.hash = "#/panel/destek"; };

  let body: React.ReactNode = null;
  if (tab === "hesap") body = <ClientAccount user={user} onLogout={onLogout} onExpired={onExpired} />;
  else if (tab === "destek") body = <ClientTickets route={route} onExpired={onExpired} />;
  else if (tab === "yeni") body = <ClientNewService user={user} />;
  else if (loading && !data) body = <Loading />;
  else if (error) body = <ErrorBox message={error} retry={reload} />;
  else if (tab === "siparisler") body = <ClientOrders route={route} invoices={invoices} onExpired={onExpired} />;
  else if (tab === "ozet") body = <ClientHome services={services} invoices={invoices} />;
  else if (tab === "hizmetler" && svcId) {
    const s = services.find((x) => String(x.id) === svcId);
    body = !s ? <ServiceNotFound /> : <ServiceDetail s={s} reload={reload} invoices={invoices.filter((i) => String(i.service_id) === String(s.id))} onExpired={onExpired} onTicket={toTicket} />;
  } else if (tab === "hizmetler") body = (
    <DataTable rows={services} rowKey={(s: any) => s.id} rowHref={(s: any) => "#/panel/services/" + s.id} searchText={(s: any) => s.domain + " " + (s.product_name || "") + " " + s.status} searchPlaceholder="Alan adı veya paket ara" pageSize={10}
      empty={{ title: "Henüz hizmetiniz yok", text: "Bir hosting paketi seçerek ilk hizmetinizi başlatın.", action: <a href="#/panel/yeni-hizmet"><Button><Plus className="size-4" /> Paket seç</Button></a> }}
      columns={[
        { key: "d", header: "Alan adı", cell: (s: any) => <a href={"#/panel/services/" + s.id} className="font-semibold text-primary hover:underline">{s.domain}</a> },
        { key: "p", header: "Paket", hideOnMobile: true, cell: (s: any) => s.product_name },
        { key: "v", header: "Vade", hideOnMobile: true, cell: (s: any) => fmtDate(s.next_due) },
        { key: "t", header: "Tutar", align: "right", cell: (s: any) => money(s.recurring ?? s.amount) },
        { key: "s", header: "Durum", cell: (s: any) => <StatusBadge status={s.status} /> },
      ]} />
  );
  else if (tab === "faturalar" && invId) {
    const inv = invoices.find((x) => String(x.id) === invId);
    body = !inv ? <InvoiceNotFound /> : <InvoicePage inv={inv} bank={data?.bank} billing={data?.billing} user={user} reload={reload} onExpired={onExpired} />;
  } else if (tab === "faturalar") body = <InvoiceList invoices={invoices} />;

  const detail = !!(svcId || invId || /^\/panel\/(orders|tickets)\//.test(route));
  return (
    <div className="mx-auto max-w-6xl">
      <section>
        {!detail && (
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div><p className="text-sm text-muted-foreground">Merhaba, {user.name}</p><h1 className="text-3xl font-extrabold">{TITLES[tab]}</h1></div>
            {tab !== "yeni" && <a href="#/panel/yeni-hizmet"><Button variant="outline"><Plus className="size-4" /> Yeni hizmet</Button></a>}
          </div>
        )}
        {!error && alerts.length > 0 && tab !== "destek" && tab !== "hesap" && tab !== "yeni" && !invId && (
          <div className="mb-6 grid gap-2" role="alert">
            {alerts.map((a) => (
              <a key={a.inv.id} href={"#/panel/invoices/" + a.inv.id} className={"flex w-full items-start gap-3 rounded-2xl border p-4 text-left text-sm " + (a.tone === "red" ? "border-rose-500/40 bg-rose-500/10" : "border-amber-500/40 bg-amber-500/10")}>
                <AlertTriangle className={"mt-0.5 size-5 shrink-0 " + (a.tone === "red" ? "text-rose-600 dark:text-rose-300" : "text-amber-600 dark:text-amber-300")} />
                <span className="min-w-0 flex-1"><b className="block">{a.title}</b><span className="text-muted-foreground">{a.text}</span>{a.inv.reminded_at && <span className="mt-1 block text-xs text-muted-foreground">Hatırlatma gönderildi: {fmtDate(a.inv.reminded_at)}</span>}</span>
                <span className="shrink-0 text-xs font-semibold text-primary">Faturaya git</span>
              </a>
            ))}
          </div>
        )}
        <motion.div key={route.split("?")[0]} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{body}</motion.div>
      </section>
    </div>
  );
}
