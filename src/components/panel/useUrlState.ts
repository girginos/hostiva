import { useCallback, useEffect, useState } from "react";

function readParam(key: string, def: string) {
  if (typeof window === "undefined") return def;
  const qs = window.location.hash.split("?")[1] || "";
  return new URLSearchParams(qs).get(key) ?? def;
}

// Arama, sayfa, filtre gibi değerleri adresin ?x=y kısmında tutar; detaydan dönünce liste kaldığı yerde açılır.
export function useUrlState(key: string, def = ""): [string, (v: string) => void] {
  const [v, setV] = useState(() => readParam(key, def));
  useEffect(() => {
    const f = () => setV(readParam(key, def));
    f();
    window.addEventListener("hashchange", f);
    window.addEventListener("urlstate", f);
    return () => { window.removeEventListener("hashchange", f); window.removeEventListener("urlstate", f); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback((n: string) => {
    const [path, qs = ""] = window.location.hash.split("?");
    const p = new URLSearchParams(qs);
    if (!n || n === def) p.delete(key); else p.set(key, n);
    const s = p.toString();
    window.history.replaceState(null, "", (path || "#/") + (s ? "?" + s : ""));
    window.dispatchEvent(new Event("urlstate"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, def]);
  return [v, set];
}
