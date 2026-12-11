import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, PANELS } from "./api";

export type P = { onExpired: () => void };

export async function call(onExpired: () => void, path: string, method: string, body?: any, ok?: string) {
  try { const r = await api(path, method, body); if (ok) toast.success(ok); return r ?? true; }
  catch (e: any) { if (e.status === 401) onExpired(); toast.error(e.message); return null; }
}

export function Opt({ value, onChange, items }: { value: string; onChange: (v: string) => void; items: [string, string][] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{items.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
    </Select>
  );
}

// Panel türü seçimi: kapalı modülün türü listede görünür ama seçilemez.
export function PanelOpt({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [off, setOff] = useState<string[]>([]);
  useEffect(() => {
    api<any>("modules").then((r) => setOff((r?.modules || []).filter((m: any) => !m.enabled).map((m: any) => m.kind))).catch(() => {});
  }, []);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{Object.entries(PANELS).map(([k, v]) => <SelectItem key={k} value={k} disabled={off.includes(k) && k !== value}>{v.name}{off.includes(k) ? " (modül kapalı)" : ""}</SelectItem>)}</SelectContent>
    </Select>
  );
}

export const PANEL_ITEMS: [string, string][] = Object.entries(PANELS).map(([k, v]) => [k, v.name]);
