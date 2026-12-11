import { useEffect } from "react";
import AuthForm from "./AuthForm";
import { Loading, useLoad } from "./common";
import { invoiceAlerts } from "./ClientInvoices";
import Dashboard from "./ClientDashboard";
import { Logo, ThemeButton } from "./Header";
import PanelShell from "./panel/PanelShell";
import { CLIENT_BASE, CLIENT_NAV } from "./panel/clientNav";

function tabOf(route: string) {
  let k = route.slice(CLIENT_BASE.length).replace(/^\//, "").split("/")[0];
  if (k === "services") k = "hizmetler";
  if (k === "yeni-hizmet") k = "yeni";
  if (k === "invoices") k = "faturalar";
  if (k === "orders") k = "siparisler";
  if (k === "tickets") k = "destek";
  return CLIENT_NAV.some((g) => g.items.some((i) => i.k === k)) ? k : "ozet";
}

export default function ClientArea({ route, user, checked, setUser, onLogout, onExpired, dark, toggleDark }: { route: string; user: any; checked: boolean; setUser: (u: any) => void; onLogout: () => void; onExpired: () => void; dark: boolean; toggleDark: () => void }) {
  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "robots"; m.content = "noindex, nofollow";
    document.head.appendChild(m);
    return () => m.remove();
  }, []);

  const my = useLoad<any>(checked && user ? "my?bell=" + route.split("?")[0] : null);
  const notices = my.data ? invoiceAlerts(my.data.invoices || [], my.data.services || [], Number(my.data.suspend_days) || 5).slice(0, 6).map((a) => ({ id: String(a.inv.id), title: a.title, text: a.text, href: "#/panel/invoices/" + a.inv.id })) : [];

  if (!checked || !user) return (
    <div className="min-h-screen bg-gradient-to-br from-violet-100 via-background to-orange-50 text-foreground dark:from-violet-950 dark:via-background dark:to-fuchsia-950">
      <div className="flex h-16 items-center justify-between px-4"><Logo /><div className="flex items-center gap-3"><a href="#/" className="text-xs text-muted-foreground hover:underline">Siteye git</a><ThemeButton dark={dark} toggle={toggleDark} /></div></div>
      {!checked ? <Loading /> : (
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-10 md:grid-cols-2">
          <div>
            <h1 className="text-4xl font-extrabold">Müşteri paneli</h1>
            <p className="mt-3 text-muted-foreground">Hizmetlerinizi, faturalarınızı ve destek taleplerinizi tek yerden takip edin.</p>
            <ul className="mt-6 grid gap-3 text-sm">
              {["Hizmet durumu ve vade tarihleri", "Kontrol paneli giriş adresi", "Fatura geçmişi", "Destek talebi yazışmaları"].map((x) => <li key={x} className="flex items-center gap-2"><span className="size-2 rounded-full bg-fuchsia-500" />{x}</li>)}
            </ul>
          </div>
          <div className="flex justify-center"><AuthForm allowRegister title="Hesabınıza girin" onDone={(u) => { setUser(u); window.location.hash = "#/panel"; }} /></div>
        </div>
      )}
    </div>
  );

  const tab = tabOf(route);
  return (
    <PanelShell title="Müşteri paneli" home="#/panel" nav={CLIENT_NAV} active={tab} user={user} onLogout={onLogout} dark={dark} toggleDark={toggleDark} accountHref="#/panel/hesap" notices={notices}>
      <Dashboard tab={tab} route={route} user={user} onLogout={onLogout} onExpired={onExpired} />
    </PanelShell>
  );
}
