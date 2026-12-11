import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money } from "./api";
import { useLoad, Loading, ErrorBox, Empty, PanelBadge } from "./common";
import { Detail, Thumb, CycleSwitch, specs } from "./Packages";
import { useUrlState } from "./panel/useUrlState";

const CATS: [string, string][] = [["all", "Tümü"], ["cpanel", "cPanel"], ["plesk", "Plesk"], ["wordpress", "WordPress"], ["nodejs", "Node.js"], ["reseller", "Reseller"], ["directadmin", "DirectAdmin"]];

// Müşteri panelinde yeni hizmet akışı: paket seç → alan adı, fatura bilgisi ve eklentiler → sipariş.
export default function ClientNewService({ user }: { user: any }) {
  const { data, error, loading, reload } = useLoad<any>("products");
  const [pick, setPick] = useUrlState("paket", "");
  const [cat, setCat] = useUrlState("kategori", "all");
  const [cycle, setCycle] = useState("aylik");
  const all: any[] = data?.products || [];
  const list = cat === "all" ? all : all.filter((p) => p.category === cat);
  const cats = CATS.filter(([k]) => k === "all" || all.some((p) => p.category === k));
  const sel = pick ? all.find((p) => String(p.id) === pick && !p.full && !p.sale_closed) : null;

  if (loading && !data) return <Loading />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (sel) return <Detail p={sel} user={user} embedded initialCycle={cycle} back={() => setPick("")} />;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">1. Paketi seçin · 2. Alan adı ve fatura bilgilerini yazın · 3. Havale/EFT ile ödeyin, onaydan sonra hesabınız açılır.</p>
        <CycleSwitch cycle={cycle} setCycle={setCycle} />
      </div>
      {cats.length > 2 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Paket kategorisi">
          {cats.map(([k, l]) => <button key={k} aria-pressed={cat === k} onClick={() => setCat(k)} className={"min-h-11 rounded-full border px-4 text-sm font-bold " + (cat === k ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}>{l}</button>)}
        </div>
      )}
      {list.length === 0 ? <Empty title="Satışta paket yok" text="Şu an sipariş verilebilecek bir paket bulunmuyor. Destek talebi açabilirsiniz." action={<a href="#/panel/destek"><Button>Destek talebi aç</Button></a>} /> : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => {
            const closed = !!p.full || !!p.sale_closed;
            return (
              <div key={p.id} className="flex flex-col rounded-2xl border bg-card p-5">
                <Thumb p={p} className="mb-4 aspect-[3/2] w-full rounded-xl" />
                <div className="flex flex-wrap items-center gap-2"><PanelBadge panel={p.panel} />{closed && <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300">{p.sale_closed ? "Satışa kapalı" : "Kapasite doldu"}</span>}</div>
                <h2 className="mt-2 text-lg font-extrabold">{p.name}</h2>
                <p className="mt-3 text-2xl font-extrabold">{money(cycle === "yillik" ? p.price_yearly : p.price_monthly)}<span className="text-sm font-medium text-muted-foreground"> / {cycle === "yillik" ? "yıl" : "ay"}</span></p>
                <ul className="my-4 grid gap-1.5 text-sm">
                  {specs(p).slice(0, 4).map((s) => <li key={s.label} className="flex items-center gap-2"><s.icon className="size-4 text-primary" /><span className="font-semibold">{s.value}</span> <span className="text-muted-foreground">{s.label}</span></li>)}
                </ul>
                <Button className="mt-auto w-full" variant={p.featured ? "default" : "outline"} disabled={closed} onClick={() => { setPick(String(p.id)); window.scrollTo(0, 0); }}>{closed ? "Sipariş alınamıyor" : <>Bu paketi seç <ArrowRight className="size-4" /></>}</Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
