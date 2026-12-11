import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money } from "./api";
import { useLoad, PanelBadge } from "./common";
import { call, Opt, type P } from "./AdminShared";
import DataTable from "./panel/DataTable";
import ConfirmDialog from "./panel/ConfirmDialog";
import { useUrlState } from "./panel/useUrlState";
import ProductForm, { CAT_ITEMS } from "./ProductForm";

const CATS: [string, string][] = [["all", "Tüm kategoriler"], ...CAT_ITEMS];
const SALE: [string, string][] = [["all", "Tüm durumlar"], ["on", "Satışta"], ["off", "Pasif"]];

export function AdminProducts({ onExpired }: P) {
  const { data, error, loading, reload } = useLoad<any>("products?all=1", onExpired);
  const [cat, setCat] = useUrlState("cat", "all");
  const [sale, setSale] = useUrlState("sale", "all");
  const [edit, setEdit] = useState<any>(null);
  const [del, setDel] = useState<any>(null);
  const rows = (data?.products || []).filter((p: any) => (cat === "all" || p.category === cat) && (sale === "all" || (sale === "on") === !!p.active));
  const doDel = async () => { const p = del; setDel(null); if (p && (await call(onExpired, "products?id=" + p.id, "DELETE", undefined, "Paket silindi."))) reload(); };

  return (
    <>
      <DataTable
        rows={data ? rows : null}
        loading={loading}
        error={error}
        retry={reload}
        rowKey={(p: any) => p.id}
        searchText={(p: any) => p.name + " " + p.category + " " + (p.panel_plan || "")}
        searchPlaceholder="Paket adı veya kategori ara"
        filters={<><div className="w-44"><Opt value={cat} onChange={setCat} items={CATS} /></div><div className="w-40"><Opt value={sale} onChange={setSale} items={SALE} /></div></>}
        activeFilters={[...(cat !== "all" ? [{ label: "Kategori: " + (CATS.find((c) => c[0] === cat)?.[1] || cat), clear: () => setCat("all") }] : []), ...(sale !== "all" ? [{ label: SALE.find((c) => c[0] === sale)?.[1] || sale, clear: () => setSale("all") }] : [])]}
        toolbar={<Button onClick={() => setEdit({})}><Plus className="size-4" /> Paket ekle</Button>}
        empty={{ title: "Paket yok", text: "İlk hosting paketinizi ekleyin.", action: <Button onClick={() => setEdit({})}>Paket ekle</Button> }}
        columns={[
          { key: "n", header: "Paket", cell: (p: any) => <span className="font-semibold">{p.name}<span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">{p.category}</span>{p.featured && <span className="ml-2 text-xs text-fuchsia-600 dark:text-fuchsia-300">öne çıkan</span>}</span> },
          { key: "p", header: "Panel", hideOnMobile: true, cell: (p: any) => <PanelBadge panel={p.panel} /> },
          { key: "k", header: "Kaynak ve panel paketi", hideOnMobile: true, cell: (p: any) => <span className="text-muted-foreground">{p.disk_gb} GB · {p.sites} site · {p.emails} e-posta<span className={"block text-xs " + (p.panel_plan ? "" : "font-semibold text-amber-700 dark:text-amber-300")}>{p.panel_plan ? "Panel paketi: " + p.panel_plan : "Panel paketi eşleştirilmedi"}</span></span> },
          { key: "m", header: "Aylık", align: "right", cell: (p: any) => money(p.price_monthly) },
          { key: "y", header: "Yıllık", align: "right", hideOnMobile: true, cell: (p: any) => money(p.price_yearly) },
          { key: "s", header: "Durum", cell: (p: any) => <span className={"text-xs font-bold " + (p.active ? "text-emerald-600 dark:text-emerald-300" : "text-muted-foreground")}>{p.active ? "● Satışta" : "○ Pasif"}</span> },
          { key: "a", header: "", align: "right", cell: (p: any) => <span className="flex justify-end gap-1"><Button size="icon" variant="ghost" aria-label={p.name + " paketini düzenle"} onClick={() => setEdit(p)}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={p.name + " paketini sil"} onClick={() => setDel(p)}><Trash2 className="size-4 text-rose-500" /></Button></span> },
        ]}
      />
      <ProductForm edit={edit} onClose={() => setEdit(null)} onSaved={reload} onExpired={onExpired} />
      <ConfirmDialog open={!!del} title={(del?.name || "") + " paketi silinsin mi?"} text="Paket kalıcı olarak silinir. Bu pakete bağlı hizmetler varsa sunucu işlemi reddedebilir." onConfirm={doDel} onCancel={() => setDel(null)} />
    </>
  );
}
