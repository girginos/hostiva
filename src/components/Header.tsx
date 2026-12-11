import { useState } from "react";
import { Menu, Moon, Server, Sun, X, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";

const LINKS = [
  { href: "#/", label: "Ana sayfa", r: "/" },
  { href: "#/paketler", label: "Paketler", r: "/paketler" },
  { href: "#/siparis-takip", label: "Sipariş takibi", r: "/siparis-takip" },
  { href: "#/moduller", label: "Modüller & API", r: "/moduller" },
];

export function Logo() {
  return (
    <a href="#/" className="flex items-center gap-2 font-extrabold tracking-tight">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-orange-400 text-white"><Server className="size-5" /></span>
      <span className="text-lg">Hostiva</span>
    </a>
  );
}

export function ThemeButton({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  return (
    <Button variant="outline" size="icon" onClick={toggle} aria-label={dark ? "Açık temaya geç" : "Koyu temaya geç"}>
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

export function Header({ route, user, dark, toggleDark }: { route: string; user: any; dark: boolean; toggleDark: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Ana menü">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className={"rounded-lg px-3 py-2 text-sm font-semibold transition-colors " + (route === l.r ? "bg-muted text-primary" : "text-muted-foreground hover:text-foreground")}>{l.label}</a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeButton dark={dark} toggle={toggleDark} />
          <a href="#/panel" className="hidden sm:block"><Button><UserRound className="size-4" />{user ? "Panelim" : "Müşteri girişi"}</Button></a>
          <Button variant="outline" size="icon" className="md:hidden" onClick={() => setOpen(!open)} aria-label="Menüyü aç">{open ? <X className="size-4" /> : <Menu className="size-4" />}</Button>
        </div>
      </div>
      {open && (
        <nav className="border-t bg-background px-4 py-3 md:hidden" aria-label="Mobil menü">
          {[...LINKS, { href: "#/panel", label: user ? "Panelim" : "Müşteri girişi", r: "/panel" }].map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 font-semibold hover:bg-muted">{l.label}</a>
          ))}
        </nav>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 md:grid-cols-[2fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-sm text-muted-foreground">Alan adı tescili olmadan, yalnız hosting hizmetine odaklanan sade müşteri ve yönetim yazılımı.</p>
        </div>
        <nav aria-label="Alt menü" className="grid content-start gap-2 text-sm">
          <p className="font-bold">Site</p>
          {LINKS.map((l) => <a key={l.href} href={l.href} className="text-muted-foreground hover:text-foreground">{l.label}</a>)}
        </nav>
        <div className="grid content-start gap-2 text-sm">
          <p className="font-bold">Müşteriler</p>
          <a href="#/panel" className="text-muted-foreground hover:text-foreground">Müşteri paneli</a>
          <a href="#/paketler" className="text-muted-foreground hover:text-foreground">Yeni hizmet al</a>
        </div>
      </div>
      <p className="border-t py-5 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} Hostiva · Hosting CRM</p>
    </footer>
  );
}
