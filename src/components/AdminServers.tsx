import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLoad, PanelBadge } from "./common";
import { call, Opt, PANEL_ITEMS, type P } from "./AdminShared";
import DataTable from "./panel/DataTable";
import ConfirmDialog from "./panel/ConfirmDialog";
import { useUrlState } from "./panel/useUrlState";
import { adminLink } from "./panel/adminLinks";
import ServerForm from "./ServerForm";

const link = "font-semibold text-primary hover:underline";

export function Capacity({ s }: { s: any }) {
  const pct = Math.min(100, (Number(s.accounts) / Math.max(1, Number(s.max_accounts))) * 100);
  return (
    <div className="min-w-28">
      <div className="flex justify-between text-xs"><span>{s.accounts} / {s.max_accounts}</span>{Number(s.accounts) >= Number(s.max_accounts) && <span className="font-bold text-rose-600 dark:text-rose-300">Dolu</span>}</div>
      <div className="mt-1 h-2 rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Sunucu doluluğu"><div className="h-2 rounded-full bg-primary" style={{ width: pct + "%" }} /></div>
    </div>
  );
}

export function AdminServers({ onExpired }: P) {
  const { data, error, loading, reload } = useLoad<any>("servers", onExpired);
  const pl = useLoad<any>("panels", onExpired);
  const [panel, setPanel] = useUrlState("panel", "all");
  const [edit, setEdit] = useState<any>(null);
  const [del, setDel] = useState<any>(null);
  const rows = (data?.servers || []).filter((s: any) => panel === "all" || s.panel === panel);
  const connName = (id: any) => (pl.data?.panels || []).find((p: any) => p.id === id)?.name || "#" + id;
  const doDel = async () => { const s = del; setDel(null); if (s && (await call(onExpired, "servers?id=" + s.id, "DELETE", undefined, "Sunucu kaydı silindi."))) reload(); };
  return (
    <>
      <DataTable
        rows={data ? rows : null}
        loading={loading}
        error={error}
        retry={reload}
        rowKey={(s: any) => s.id}
        rowHref={(s: any) => adminLink.server(s.id)}
        searchText={(s: any) => s.name + " " + s.hostname + " " + s.ip}
        searchPlaceholder="Sunucu adı, adres veya IP ara"
        filters={<div className="w-44"><Opt value={panel} onChange={setPanel} items={[["all", "Tüm paneller"], ...PANEL_ITEMS]} /></div>}
        activeFilters={panel !== "all" ? [{ label: "Panel: " + (PANEL_ITEMS.find((x) => x[0] === panel)?.[1] || panel), clear: () => setPanel("all") }] : []}
        toolbar={<Button onClick={() => setEdit({})}><Plus className="size-4" /> Sunucu ekle</Button>}
        empty={{ title: "Sunucu yok", text: "Hesapların açılacağı ilk sunucuyu tanımlayın.", action: <Button onClick={() => setEdit({})}>Sunucu ekle</Button> }}
        columns={[
          { key: "n", header: "Sunucu", cell: (s: any) => <span><a href={adminLink.server(s.id)} className={link}>{s.name}</a><span className="block text-xs text-muted-foreground">{s.hostname}{s.ip ? " · " + s.ip : ""}</span></span> },
          { key: "p", header: "Panel", cell: (s: any) => <PanelBadge panel={s.panel} /> },
          { key: "b", header: "Panel bağlantısı", hideOnMobile: true, cell: (s: any) => <span className={"text-xs font-semibold " + (s.panel_id ? "" : "text-amber-700 dark:text-amber-300")}>{s.panel_id ? connName(s.panel_id) : "Atanmadı"}</span> },
          { key: "c", header: "Doluluk", cell: (s: any) => <Capacity s={s} /> },
          { key: "d", header: "Durum", hideOnMobile: true, cell: (s: any) => <span className={"text-xs font-bold " + (s.active ? "text-emerald-600 dark:text-emerald-300" : "text-muted-foreground")}>{s.active ? "● Yeni hesaba açık" : "○ Kapalı"}</span> },
          { key: "a", header: "", align: "right", cell: (s: any) => <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}><Button size="icon" variant="ghost" aria-label={s.name + " sunucusunu düzenle"} onClick={() => setEdit(s)}><Pencil className="size-4" /></Button><Button size="icon" variant="ghost" aria-label={s.name + " sunucusunu sil"} onClick={() => setDel(s)}><Trash2 className="size-4 text-rose-500" /></Button></span> },
        ]}
      />
      <ServerForm edit={edit} onClose={() => setEdit(null)} onSaved={reload} onExpired={onExpired} />
      <ConfirmDialog open={!!del} title={(del?.name || "") + " kaydı silinsin mi?"} text="Sunucu kaydı silinir; panelde herhangi bir değişiklik yapılmaz. Hesapları olan sunucunun silinmesi sunucu tarafından reddedilebilir." onConfirm={doDel} onCancel={() => setDel(null)} />
    </>
  );
}
