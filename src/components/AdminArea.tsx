import { useEffect } from "react";
import { toast } from "sonner";
import { api, money } from "./api";
import { motion } from "motion/react";
import { LogOut, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import PanelConnections from "./PanelConnections";
import Offers from "./Offers";
import AdminOrders from "./AdminOrders";
import Reports from "./Reports";
import AuthForm from "./AuthForm";
import { AdminInvoiceDetail } from "./AdminInvoiceDetail";
import { AdminOrderDetail } from "./AdminOrderDetail";
import { AdminTickets } from "./AdminTickets";
import { AdminTicketDetail } from "./AdminTicketDetail";
import { Logo, ThemeButton } from "./Header";
import { Loading, PasswordCard, useLoad } from "./common";
import { InvoiceSettingsPage } from "./InvoiceSettingsPage";
import { AdminDashboard } from "./AdminDashboard";
import { AdminServices } from "./AdminServices";
import { AdminServiceDetail } from "./AdminServiceDetail";
import { AdminInvoices } from "./AdminInvoices";
import { AdminClients } from "./AdminClients";
import { AdminClientDetail } from "./AdminClientDetail";
import { AdminProducts } from "./AdminProducts";
import { AdminServers } from "./AdminServers";
import { AdminServerDetail } from "./AdminServerDetail";
import { AdminModules } from "./AdminModules";
import PanelShell from "./panel/PanelShell";
import { ADMIN_BASE, ADMIN_NAV } from "./panel/adminNav";

let billingRan = false;

const KINDS: Record<string, [string, string]> = { musteri: ["Müşteriler", "customers"], hizmet: ["Hizmetler", "services"], fatura: ["Faturalar", "invoices"], siparis: ["Siparişler", "orders"], destek: ["Destek talepleri", "tickets"] };
const ALIAS: Record<string, string> = { servers: "sunucular", customers: "musteriler", services: "hizmetler", invoices: "faturalar", orders: "siparisler", tickets: "destek" };
async function searchRecords(q: string) {
  const r: any = await api("admin-search?q=" + encodeURIComponent(q));
  return (r.results || []).map((x: any) => ({ key: x.kind + x.id, group: KINDS[x.kind]?.[0] || x.kind, title: x.title, sub: x.sub, href: "#" + ADMIN_BASE + "/" + (KINDS[x.kind]?.[1] || "") + "/" + x.id }));
}

function tabOf(route: string) {
  const k0 = route.slice(ADMIN_BASE.length).replace(/^\//, "").split("/")[0];
  const k = ALIAS[k0] || k0;
  return ADMIN_NAV.some((g) => g.items.some((i) => i.k === k)) ? k : "gosterge";
}

function Bare({ dark, toggleDark, children }: { dark: boolean; toggleDark: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "robots"; m.content = "noindex, nofollow";
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="flex h-16 items-center justify-between px-4"><Logo /><div className="flex items-center gap-3"><a href="#/" className="text-xs text-muted-foreground hover:underline">Siteye git</a><ThemeButton dark={dark} toggle={toggleDark} /></div></div>
      {children}
    </div>
  );
}

export default function AdminArea({ route, user, checked, setUser, onLogout, onExpired, dark, toggleDark }: { route: string; user: any; checked: boolean; setUser: (u: any) => void; onLogout: () => void; onExpired: () => void; dark: boolean; toggleDark: () => void }) {
  const tab = tabOf(route);
  const parts = route.slice(ADMIN_BASE.length).replace(/^\//, "").split("/");
  const customerId = parts[0] === "customers" && parts[1] ? parts[1] : "";
  const serviceId = parts[0] === "services" && parts[1] ? parts[1].split("?")[0] : "";
  const rid = (k: string) => (parts[0] === k && parts[1] ? parts[1].split("?")[0] : "");
  const invoiceId = rid("invoices"), orderId = rid("orders"), ticketId = rid("tickets"), serverId = rid("servers");
  useEffect(() => {
    if (!user || user.role !== "yonetici" || billingRan) return;
    billingRan = true;
    api("admin-billing", "POST", {}).then((r: any) => {
      if (r && (r.created || r.suspended || r.resumed)) toast.success(`Otomatik faturalama: ${r.created} fatura, ${r.suspended} askı, ${r.resumed} açılış.`);
      if (r && (r.errors || []).length) toast.error(r.errors[0]);
    }).catch(() => {});
  }, [user]);

  const stats = useLoad<any>(user?.role === "yonetici" ? "admin-stats?bell=" + route.split("?")[0] : null, onExpired);
  const al = stats.data?.alerts || {};
  const sv = stats.data?.services || {};
  const noticeList = [
    al.notified_count > 0 && { id: "n", title: al.notified_count + " ödeme bildirimi onay bekliyor", text: "Faturaları açıp onaylayın veya reddedin.", href: "#" + ADMIN_BASE + "/faturalar?status=bildirildi" },
    al.overdue_count > 0 && { id: "o", title: al.overdue_count + " vadesi geçmiş fatura", text: "Toplam " + money(al.overdue_total || 0), href: "#" + ADMIN_BASE + "/faturalar?status=odenmedi" },
    stats.data?.open_tickets > 0 && { id: "t", title: stats.data.open_tickets + " açık destek talebi", href: "#" + ADMIN_BASE + "/destek" },
    sv.beklemede > 0 && { id: "b", title: sv.beklemede + " hizmet hesap açılmayı bekliyor", href: "#" + ADMIN_BASE + "/hizmetler?status=beklemede" },
    sv.askida > 0 && { id: "a", title: sv.askida + " askıda hizmet", href: "#" + ADMIN_BASE + "/hizmetler?status=askida" },
    al.due_soon_count > 0 && { id: "d", title: al.due_soon_count + " hizmetin vadesi 7 gün içinde", href: "#" + ADMIN_BASE + "/hizmetler" },
  ].filter(Boolean) as { id: string; title: string; text?: string; href: string }[];

  if (!checked) return <Bare dark={dark} toggleDark={toggleDark}><Loading /></Bare>;
  if (!user) return <Bare dark={dark} toggleDark={toggleDark}><div className="flex justify-center px-4 py-12"><AuthForm allowRegister={false} title="Yönetici girişi" onDone={setUser} /></div></Bare>;
  if (user.role !== "yonetici") return (
    <Bare dark={dark} toggleDark={toggleDark}>
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center">
        <ShieldAlert className="size-10 text-rose-500" />
        <h1 className="text-2xl font-extrabold">Bu alana erişim yetkiniz yok</h1>
        <p className="text-muted-foreground">Yönetim paneli yalnız yönetici hesaplarına açıktır.</p>
        <Button variant="outline" onClick={onLogout}>Farklı hesapla gir</Button>
      </div>
    </Bare>
  );

  const map: Record<string, React.ReactNode> = {
    gosterge: <AdminDashboard onExpired={onExpired} />,
    hizmetler: serviceId ? <AdminServiceDetail key={serviceId} id={serviceId} onExpired={onExpired} /> : <AdminServices onExpired={onExpired} />,
    siparisler: orderId ? <AdminOrderDetail key={orderId} id={orderId} onExpired={onExpired} /> : <AdminOrders onExpired={onExpired} />,
    faturalar: invoiceId ? <AdminInvoiceDetail key={invoiceId} id={invoiceId} onExpired={onExpired} /> : <AdminInvoices onExpired={onExpired} />,
    "fatura-ayarlari": <InvoiceSettingsPage onExpired={onExpired} />,
    raporlar: <Reports onExpired={onExpired} />,
    musteriler: customerId ? <AdminClientDetail key={customerId} id={customerId} onExpired={onExpired} me={user} /> : <AdminClients onExpired={onExpired} me={user} />,
    paketler: <AdminProducts onExpired={onExpired} />,
    kodlar: <Offers onExpired={onExpired} />,
    sunucular: serverId ? <AdminServerDetail key={serverId} id={serverId} onExpired={onExpired} /> : <AdminServers onExpired={onExpired} />,
    paneller: <PanelConnections onExpired={onExpired} />,
    moduller: <AdminModules onExpired={onExpired} />,
    destek: ticketId ? <AdminTicketDetail key={ticketId} id={ticketId} onExpired={onExpired} /> : <AdminTickets onExpired={onExpired} />,
    hesap: (
      <div className="grid max-w-2xl gap-4">
        <div className="rounded-2xl border bg-card p-6"><p className="text-sm text-muted-foreground">Yönetici</p><p className="text-xl font-bold">{user.name}</p><p className="text-sm text-muted-foreground">@{user.login}</p><Button variant="outline" className="mt-4" onClick={onLogout}><LogOut className="size-4" /> Çıkış yap</Button></div>
        <PasswordCard onExpired={onExpired} />
      </div>
    ),
  };
  const label = ADMIN_NAV.flatMap((g) => g.items).find((i) => i.k === tab)?.label;

  return (
    <PanelShell title="Yönetim" home={"#" + ADMIN_BASE} nav={ADMIN_NAV} active={tab} user={user} onLogout={onLogout} dark={dark} toggleDark={toggleDark} accountHref={"#" + ADMIN_BASE + "/hesap"} searchRecords={searchRecords} notices={noticeList}>
      {!customerId && !serviceId && !invoiceId && !orderId && !ticketId && !serverId && <h1 className="mb-5 text-2xl font-extrabold md:text-3xl">{label}</h1>}
      <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{map[tab]}</motion.div>
    </PanelShell>
  );
}
