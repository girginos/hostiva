import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Bell, ChevronsUpDown, ExternalLink, LogOut, Moon, Search, Server, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger, useSidebar,
} from "@/components/ui/sidebar";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Separator } from "@/components/ui/separator";

export type NavItem = { k: string; label: string; icon: ComponentType<{ className?: string }>; href: string };
export type NavGroup = { label: string; items: NavItem[] };
export type Crumb = { label: string; href?: string };
export type Notice = { id: string; title: string; text?: string; href?: string };
export type RecordHit = { key: string; group: string; title: string; sub?: string; href: string };

type Props = {
  title: string;
  home: string;
  nav: NavGroup[];
  active: string;
  user: any;
  onLogout: () => void;
  dark: boolean;
  toggleDark: () => void;
  crumbs?: Crumb[];
  notices?: Notice[];
  accountHref?: string;
  searchRecords?: (q: string) => Promise<RecordHit[]>;
  children: ReactNode;
};

function Logo({ href, title }: { href: string; title: string }) {
  return (
    <a href={href} className="flex items-center gap-2 px-2 py-1.5 font-extrabold tracking-tight">
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-violet-600 via-fuchsia-500 to-orange-400 text-white"><Server className="size-5" /></span>
      <span className="leading-tight"><span className="block text-base">Hostiva</span><span className="block text-xs font-semibold text-muted-foreground">{title}</span></span>
    </a>
  );
}

function NavLinks({ nav, active }: { nav: NavGroup[]; active: string }) {
  const { setOpenMobile } = useSidebar();
  return (
    <>
      {nav.map((g) => (
        <SidebarGroup key={g.label}>
          <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {g.items.map((n) => (
                <SidebarMenuItem key={n.k}>
                  <SidebarMenuButton asChild isActive={active === n.k} className="h-10 md:h-9">
                    <a href={n.href} onClick={() => setOpenMobile(false)} aria-current={active === n.k ? "page" : undefined}><n.icon className="size-4" /><span>{n.label}</span></a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
}

function UserBlock({ user, onLogout, accountHref }: { user: any; onLogout: () => void; accountHref?: string }) {
  const initial = String(user?.name || user?.login || "?").trim().charAt(0).toUpperCase();
  return (
    <div className="flex items-center gap-2 rounded-xl border bg-background p-2">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/15 font-bold text-primary">{initial}</span>
      <a href={accountHref} className="min-w-0 flex-1 text-sm leading-tight"><span className="block truncate font-semibold">{user?.name}</span><span className="block truncate text-xs text-muted-foreground">@{user?.login}</span></a>
      <Button variant="ghost" size="icon" onClick={onLogout} aria-label="Çıkış yap" className="size-11 md:size-9"><LogOut className="size-4" /></Button>
    </div>
  );
}

export default function PanelShell({ title, home, nav, active, user, onLogout, dark, toggleDark, crumbs = [], notices = [], accountHref, searchRecords, children }: Props) {
  const [cmd, setCmd] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<RecordHit[]>([]);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const t = q.trim();
    if (!searchRecords || !cmd || t.length < 2) { setHits([]); setSearching(false); return; }
    let alive = true;
    setSearching(true);
    const h = setTimeout(() => {
      searchRecords(t).then((r) => { if (alive) setHits(r); }).catch(() => { if (alive) setHits([]); }).finally(() => { if (alive) setSearching(false); });
    }, 250);
    return () => { alive = false; clearTimeout(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, cmd]);
  const groups = Array.from(new Set(hits.map((h) => h.group)));
  const items = nav.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));
  const current = items.find((i) => i.k === active);

  useEffect(() => {
    let m = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const created = !m;
    if (!m) { m = document.createElement("meta"); m.name = "robots"; document.head.appendChild(m); }
    const prev = m.content;
    m.content = "noindex, nofollow";
    const oldTitle = document.title;
    document.title = (current ? current.label + " · " : "") + title + " · Hostiva";
    return () => { document.title = oldTitle; if (created) m!.remove(); else m!.content = prev; };
  }, [title, current?.label]);

  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmd((v) => !v); } };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);

  const go = (href: string) => { setCmd(false); setQ(""); window.location.hash = href; };

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader className="border-b"><Logo href={home} title={title} /></SidebarHeader>
        <SidebarContent><NavLinks nav={nav} active={active} /></SidebarContent>
        <SidebarFooter className="border-t"><UserBlock user={user} onLogout={onLogout} accountHref={accountHref} /></SidebarFooter>
      </Sidebar>
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur md:px-5">
          <SidebarTrigger className="size-11 md:size-8" aria-label="Menüyü aç veya kapat" />
          <Separator orientation="vertical" className="mx-1 h-5" />
          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList className="flex-nowrap">
              <BreadcrumbItem className="hidden sm:inline-flex"><BreadcrumbLink href={home}>{title}</BreadcrumbLink></BreadcrumbItem>
              {current && <BreadcrumbSeparator className="hidden sm:block" />}
              {current && (crumbs.length === 0
                ? <BreadcrumbItem><BreadcrumbPage className="truncate">{current.label}</BreadcrumbPage></BreadcrumbItem>
                : <BreadcrumbItem><BreadcrumbLink href={current.href} className="truncate">{current.label}</BreadcrumbLink></BreadcrumbItem>)}
              {crumbs.map((c, i) => (
                <span key={i} className="inline-flex min-w-0 items-center gap-1.5">
                  <BreadcrumbSeparator />
                  <BreadcrumbItem className="min-w-0">{c.href && i < crumbs.length - 1 ? <BreadcrumbLink href={c.href}>{c.label}</BreadcrumbLink> : <BreadcrumbPage className="truncate">{c.label}</BreadcrumbPage>}</BreadcrumbItem>
                </span>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
          <Button variant="outline" onClick={() => setCmd(true)} className="h-11 gap-2 text-muted-foreground md:h-9 md:w-56 md:justify-start" aria-label="Ara (Ctrl+K)">
            <Search className="size-4" /><span className="hidden md:inline">{searchRecords ? "Sayfa veya kayıt ara…" : "Sayfa ara…"}</span><kbd className="ml-auto hidden rounded border bg-muted px-1.5 text-[10px] md:inline">Ctrl K</kbd>
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Bildirimler" className="relative size-11 md:size-9"><Bell className="size-4" />{notices.length > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-rose-500" />}</Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-1rem)]">
              <DropdownMenuLabel>Bildirimler</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {notices.length === 0 ? <p className="px-2 py-4 text-center text-sm text-muted-foreground">Yeni bildirim yok.</p> : notices.map((n) => (
                <DropdownMenuItem key={n.id} onSelect={() => n.href && go(n.href)} className="flex-col items-start gap-0.5"><b className="text-sm">{n.title}</b>{n.text && <span className="text-xs text-muted-foreground">{n.text}</span>}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" size="icon" onClick={toggleDark} aria-label={dark ? "Açık temaya geç" : "Koyu temaya geç"} className="size-11 md:size-9">{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-11 gap-1 px-2 md:h-9" aria-label="Kullanıcı menüsü"><span className="grid size-7 place-items-center rounded-md bg-primary/15 text-xs font-bold text-primary">{String(user?.name || "?").charAt(0).toUpperCase()}</span><ChevronsUpDown className="size-3 text-muted-foreground" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="truncate">{user?.name}<span className="block text-xs font-normal text-muted-foreground">@{user?.login}</span></DropdownMenuLabel>
              <DropdownMenuSeparator />
              {accountHref && <DropdownMenuItem onSelect={() => go(accountHref)}>Hesap ayarları</DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => { window.location.hash = "#/"; }}><ExternalLink className="size-4" /> Siteye git</DropdownMenuItem>
              <DropdownMenuItem onSelect={onLogout}><LogOut className="size-4" /> Çıkış yap</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <a href="#/" className="hidden text-xs text-muted-foreground underline-offset-4 hover:underline lg:block">Siteye git</a>
        </header>
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      </SidebarInset>
      <CommandDialog open={cmd} onOpenChange={(v) => { setCmd(v); if (!v) setQ(""); }} title="Ara" description="Gitmek istediğiniz sayfayı veya kaydı yazın">
        <CommandInput placeholder={searchRecords ? "Sayfa, müşteri, hizmet, fatura, sipariş ara…" : "Sayfa ara…"} value={q} onValueChange={setQ} />
        <CommandList>
          <CommandEmpty>{searching ? "Aranıyor…" : "Sonuç bulunamadı."}</CommandEmpty>
          {groups.map((g) => (
            <CommandGroup key={g} heading={g}>
              {hits.filter((h) => h.group === g).map((h) => (
                <CommandItem key={h.key} value={q + " " + h.title + " " + h.key} onSelect={() => go(h.href)} className="min-h-11">
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{h.title}</span>{h.sub && <span className="block truncate text-xs text-muted-foreground">{h.sub}</span>}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
          {nav.map((g) => (
            <CommandGroup key={g.label} heading={g.label}>
              {g.items.map((n) => <CommandItem key={n.k} value={n.label} onSelect={() => go(n.href)}><n.icon className="size-4" />{n.label}</CommandItem>)}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </SidebarProvider>
  );
}
