import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordCard } from "./common";

export default function ClientAccount({ user, onLogout, onExpired }: { user: any; onLogout: () => void; onExpired: () => void }) {
  return (
    <div className="grid max-w-2xl gap-4">
      <section className="rounded-2xl border bg-card p-6">
        <h2 className="font-bold">Hesap bilgileri</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-muted-foreground">Ad</dt><dd className="font-semibold">{user.name}</dd>
          <dt className="text-muted-foreground">Kullanıcı adı</dt><dd className="font-semibold">{user.login}</dd>
        </dl>
        <Button variant="outline" className="mt-4 h-11 md:h-9" onClick={onLogout}><LogOut className="size-4" /> Çıkış yap</Button>
      </section>
      <PasswordCard onExpired={onExpired} />
    </div>
  );
}
