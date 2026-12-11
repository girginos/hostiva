import "./styles.css";
import { useCallback, useEffect, useState } from "react";
import { Toaster } from "@/components/ui/sonner";
import { Header, Footer } from "./components/Header";
import Home from "./components/Home";
import Packages from "./components/Packages";
import Modules from "./components/Modules";
import ClientArea from "./components/ClientArea";
import OrderTrack from "./components/Orders";
import AdminArea from "./components/AdminArea";
import { api, getToken, setToken } from "./components/api";

export default function App() {
  const [route, setRoute] = useState("/");
  const [dark, setDark] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap";
    document.head.appendChild(link);
    const read = () => {
      const h = window.location.hash.replace(/^#/, "") || "/";
      setRoute(h.split("?")[0] || "/");
      window.scrollTo(0, 0);
    };
    read();
    window.addEventListener("hashchange", read);
    let d = false;
    try { d = localStorage.getItem("hp_theme") === "dark"; } catch {}
    setDark(d);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    try { localStorage.setItem("hp_theme", dark ? "dark" : "light"); } catch {}
  }, [dark]);

  const refreshUser = useCallback(async () => {
    if (!getToken()) { setUser(null); setChecked(true); return; }
    try { const r = await api("auth"); setUser(r.user); } catch { setUser(null); }
    setChecked(true);
  }, []);

  useEffect(() => { refreshUser(); }, [refreshUser]);

  const logout = async () => {
    try { await api("auth", "POST", { action: "logout" }); } catch {}
    setToken(null);
    setUser(null);
  };
  const expired = () => { setToken(null); setUser(null); };
  const toggle = () => setDark((v) => !v);

  if (route === "/manage-7lo5hxi5in" || route.startsWith("/manage-7lo5hxi5in/")) {
    return (
      <>
        <AdminArea route={route} user={user} checked={checked} setUser={setUser} onLogout={logout} onExpired={expired} dark={dark} toggleDark={toggle} />
        <Toaster richColors position="top-right" />
      </>
    );
  }

  if (route === "/panel" || route.startsWith("/panel/") || route === "/giris") {
    return (
      <>
        <ClientArea route={route} user={user} checked={checked} setUser={setUser} onLogout={logout} onExpired={expired} dark={dark} toggleDark={toggle} />
        <Toaster richColors position="top-right" />
      </>
    );
  }

  let page = <Home />;
  if (route === "/paketler") page = <Packages user={user} />;
  else if (route === "/siparis-takip") page = <OrderTrack />;
  else if (route === "/moduller") page = <Modules />;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Header route={route} user={user} dark={dark} toggleDark={toggle} />
      <main className="flex-1">{page}</main>
      <Footer />
      <Toaster richColors position="top-right" />
    </div>
  );
}
