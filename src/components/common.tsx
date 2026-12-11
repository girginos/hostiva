import { useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { AlertTriangle, Inbox, Loader2, RefreshCw, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { api, PANELS } from "./api";

export function useLoad<T = any>(path: string | null, on401?: () => void) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    setLoading(true);
    setError("");
    api<T>(path)
      .then((d) => { if (alive) setData(d); })
      .catch((e) => { if (!alive) return; if (e.status === 401 && on401) on401(); setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, n]);
  return { data, error, loading, reload: () => setN((x) => x + 1) };
}

const STATUS: Record<string, [string, string]> = {
  beklemede: ["Beklemede", "bg-amber-500/15 text-amber-700 dark:text-amber-300"],
  aktif: ["Aktif", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"],
  askida: ["Askıda", "bg-orange-500/15 text-orange-700 dark:text-orange-300"],
  feshedildi: ["Feshedildi", "bg-slate-500/15 text-slate-600 dark:text-slate-300"],
  odenmedi: ["Ödenmedi", "bg-rose-500/15 text-rose-700 dark:text-rose-300"],
  bildirildi: ["Ödeme bildirildi", "bg-sky-500/15 text-sky-700 dark:text-sky-300"],
  odendi: ["Ödendi", "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"],
  iptal: ["İptal", "bg-slate-500/15 text-slate-600 dark:text-slate-300"],
  iade: ["İade edildi", "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300"],
  acik: ["Açık", "bg-sky-500/15 text-sky-700 dark:text-sky-300"],
  yanitlandi: ["Yanıtlandı", "bg-violet-500/15 text-violet-700 dark:text-violet-300"],
  kapali: ["Kapalı", "bg-slate-500/15 text-slate-600 dark:text-slate-300"],
  uye: ["Müşteri", "bg-sky-500/15 text-sky-700 dark:text-sky-300"],
  yonetici: ["Yönetici", "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300"],
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] || [status || "—", "bg-muted text-muted-foreground"];
  return <span className={"inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-semibold " + s[1]}>{s[0]}</span>;
}

export function PanelBadge({ panel }: { panel: string }) {
  const p = PANELS[panel];
  return <span className={"inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-semibold " + (p ? p.cls : "bg-muted text-muted-foreground")}>{p ? p.name : panel || "—"}</span>;
}

export function Loading({ text = "Yükleniyor…" }: { text?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
      <Loader2 className="size-5 animate-spin" /> {text}
    </div>
  );
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center">
      <AlertTriangle className="size-7 text-rose-600 dark:text-rose-300" />
      <p className="font-medium">{message}</p>
      {retry && <Button variant="outline" onClick={retry}><RefreshCw className="size-4" /> Tekrar dene</Button>}
    </div>
  );
}

export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-card p-10 text-center">
      <div className="grid size-12 place-items-center rounded-2xl bg-muted text-primary"><Inbox className="size-6" /></div>
      <p className="font-semibold">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{text}</p>
      {action}
    </div>
  );
}

export function Reveal({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.45, delay }}>
      {children}
    </motion.div>
  );
}

export function SectionHead({ eyebrow, title, text, center }: { eyebrow: string; title: string; text?: string; center?: boolean }) {
  return (
    <div className={"mb-10 max-w-2xl " + (center ? "mx-auto text-center" : "")}>
      <p className="mb-2 text-sm font-bold uppercase tracking-wider text-primary">{eyebrow}</p>
      <h2 className="text-3xl font-extrabold tracking-tight md:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-muted-foreground">{text}</p>}
    </div>
  );
}

export function StatCard({ label, value, icon, tone }: { label: string; value: ReactNode; icon: ReactNode; tone: string }) {
  return (
    <div className="flex h-full items-center gap-4 rounded-2xl border bg-card p-5">
      <div className={"grid size-11 shrink-0 place-items-center rounded-xl " + tone}>{icon}</div>
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="truncate text-xl font-extrabold">{value}</p>
      </div>
    </div>
  );
}

export function PasswordCard({ onExpired }: { onExpired: () => void }) {
  const [oldPw, setOld] = useState("");
  const [newPw, setNew] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 8) { toast.error("Yeni parola en az 8 karakter olmalı."); return; }
    setBusy(true);
    try {
      await api("auth", "POST", { action: "password", old: oldPw, new: newPw });
      toast.success("Parolanız güncellendi.");
      setOld(""); setNew("");
    } catch (err: any) {
      if (err.status === 401) onExpired();
      toast.error(err.message);
    } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="rounded-2xl border bg-card p-6">
      <div className="mb-4 flex items-center gap-2 font-bold"><KeyRound className="size-5 text-primary" /> Parola değiştir</div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2"><Label htmlFor="oldpw">Mevcut parola</Label><Input id="oldpw" type="password" value={oldPw} onChange={(e) => setOld(e.target.value)} required /></div>
        <div className="grid gap-2"><Label htmlFor="newpw">Yeni parola (en az 8)</Label><Input id="newpw" type="password" value={newPw} onChange={(e) => setNew(e.target.value)} required /></div>
      </div>
      <Button type="submit" className="mt-4" disabled={busy}>{busy ? "Kaydediliyor…" : "Parolayı güncelle"}</Button>
    </form>
  );
}
