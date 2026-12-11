import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, setToken } from "./api";

export default function AuthForm({ allowRegister, onDone, title }: { allowRegister: boolean; onDone: (u: any) => void; title: string }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [forgot, setForgot] = useState(false);
  const [email, setEmail] = useState("");
  const [info, setInfo] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (forgot) {
      setBusy(true);
      try {
        const r = await api("auth", "POST", { action: "forgot", login, email });
        setInfo(r.message || "Talebiniz alındı.");
      } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
      return;
    }
    if (mode === "register" && password.length < 8) { setErr("Parola en az 8 karakter olmalı."); return; }
    setBusy(true);
    try {
      const lg = login.trim();
      let r: any;
      try { r = await api("auth", "POST", { action: mode, login: lg, password, name }); }
      catch (e: any) {
        if (mode === "login" && password !== password.trim() && password.trim()) r = await api("auth", "POST", { action: mode, login: lg, password: password.trim(), name });
        else throw e;
      }
      setToken(r.token);
      toast.success(mode === "login" ? "Hoş geldiniz." : "Hesabınız oluşturuldu.");
      onDone(r.user);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="w-full max-w-md rounded-3xl border bg-card p-8 shadow-xl shadow-violet-500/10">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      {forgot && <p className="mt-2 text-sm text-muted-foreground">Kullanıcı adınızı ve siparişlerinizde kullandığınız e-posta adresini yazın; talebiniz destek ekibine iletilir.</p>}
      {allowRegister && !forgot && (
        <div className="mt-5 grid grid-cols-2 rounded-xl bg-muted p-1">
          {([["login", "Üye girişi"], ["register", "Kayıt ol"]] as const).map(([m, l]) => (
            <button type="button" key={m} onClick={() => setMode(m)} className={"rounded-lg py-2 text-sm font-bold " + (mode === m ? "bg-card text-primary shadow" : "text-muted-foreground")}>{l}</button>
          ))}
        </div>
      )}
      <div className="mt-6 grid gap-4">
        {mode === "register" && <div className="grid gap-2"><Label htmlFor="nm">Ad soyad / firma</Label><Input id="nm" value={name} onChange={(e) => setName(e.target.value)} required /></div>}
        <div className="grid gap-2"><Label htmlFor="lg">Kullanıcı adı</Label><Input id="lg" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={login} onChange={(e) => setLogin(e.target.value)} required /></div>
        {forgot ? <div className="grid gap-2"><Label htmlFor="em">Kayıtlı e-posta</Label><Input id="em" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div> : <div className="grid gap-2"><Label htmlFor="pw">Parola</Label><Input id="pw" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>}
        {info && <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">{info}</p>}
        {err && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{err}</p>}
        <Button type="submit" size="lg" disabled={busy}>{busy ? "Bekleyin…" : forgot ? "Talep gönder" : mode === "login" ? "Giriş yap" : "Hesap oluştur"}</Button>
        {allowRegister && (
          <button type="button" onClick={() => { setForgot(!forgot); setErr(""); setInfo(""); }} className="text-center text-sm font-semibold text-primary hover:underline">{forgot ? "Girişe dön" : "Şifremi unuttum"}</button>
        )}
      </div>
    </form>
  );
}
