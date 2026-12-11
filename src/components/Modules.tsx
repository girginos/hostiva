import { Reveal, SectionHead, useLoad, PanelBadge } from "./common";

const FUNCS = [
  ["create", "CreateAccount / ModuleCreate", "createacct", "webspace add", "CMD_API_ACCOUNT_USER"],
  ["suspend", "SuspendAccount / ModuleSuspend", "suspendacct", "webspace set status 16", "CMD_API_SELECT_USERS suspend"],
  ["unsuspend", "UnsuspendAccount / ModuleUnsuspend", "unsuspendacct", "webspace set status 0", "CMD_API_SELECT_USERS unsuspend"],
  ["terminate", "TerminateAccount / ModuleTerminate", "removeacct", "webspace del", "CMD_API_SELECT_USERS delete"],
];

const ENDPOINTS = [
  ["auth", "GET · POST", "ValidateLogin, ResetPassword", "Herkes"],
  ["products", "GET · POST · PUT · DELETE", "GetProducts, AddProduct", "Okuma herkes, yazma yönetici"],
  ["order", "POST", "AddOrder", "Müşteri"],
  ["my", "GET", "GetClientsProducts, GetInvoices", "Müşteri (kendi kaydı)"],
  ["tickets", "GET · POST · PUT", "OpenTicket, AddTicketReply, GetTickets", "Müşteri / yönetici"],
  ["admin-services", "GET · PUT", "ModuleCreate, ModuleSuspend, UpdateClientProduct", "Yönetici"],
  ["admin-invoices", "GET · POST · PUT", "CreateInvoice, UpdateInvoice", "Yönetici"],
  ["admin-clients", "GET · POST · DELETE", "GetClients, AddClient, DeleteClient", "Yönetici"],
  ["panels", "GET · POST · DELETE", "Panel bağlantısı, test, paket listesi, günlük", "Yönetici"],
  ["servers", "GET · POST · PUT · DELETE", "GetServers", "Yönetici"],
  ["order-track", "GET", "Sipariş takibi (takip kodu + e-posta), Siparişlerim", "Herkes / müşteri"],
  ["admin-orders", "GET · PUT", "GetOrders, UpdateOrder, ödeme onayı ve hesap açma", "Yönetici"],
  ["admin-billing", "GET · POST · PUT", "Otomatik faturalama, vade hatırlatma, kupon ve eklentiler, gün ayarları", "Yönetici"],
  ["admin-reports", "GET", "Tahsilat raporu, geciken faturalar, gelir dağılımı", "Yönetici"],
  ["modules", "GET · PUT", "Modül durumu, açma-kapama, ayarlar", "Durum herkes, değiştirme yönetici"],
  ["admin-stats", "GET", "GetStats", "Yönetici"],
];

const ROADMAP = [
  ["Hazır", "cPanel, Plesk, DirectAdmin modülleri; panel bağlantıları ve işlem günlüğü; hesap açma, askıya alma, silme.", "bg-emerald-500"],
  ["Hazır", "Sipariş, takip kodu, sunucu kapasite denetimi, indirim kodu ve eklentiler, KDV'li sıralı fatura.", "bg-sky-500"],
  ["Hazır", "Otomatik faturalama ve vade askısı (günler ayarlanır), hatırlatma, iptal/iade kaydı, tahsilat raporları.", "bg-violet-500"],
  ["İleride", "Kart ile online ödeme ağ geçidi, e-posta/SMS bildirimi ve zamanlanmış görev.", "bg-orange-500"],
];

function Diagram() {
  const boxes = [
    { x: 20, label: "cPanel / WHM", c: "#f97316" },
    { x: 230, label: "Plesk", c: "#0ea5e9" },
    { x: 440, label: "DirectAdmin", c: "#10b981" },
  ];
  return (
    <svg viewBox="0 0 620 330" className="w-full" role="img" aria-label="Çekirdek uçlardan modül kaydına ve oradan üç kontrol paneline giden mimari şema">
      <rect x="170" y="16" width="280" height="60" rx="14" fill="#7c3aed" />
      <text x="310" y="52" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="700">Çekirdek uçlar (Go)</text>
      <line x1="310" y1="76" x2="310" y2="126" stroke="#a78bfa" strokeWidth="3" />
      <rect x="170" y="126" width="280" height="60" rx="14" fill="#d946ef" />
      <text x="310" y="162" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="700">modules kaydı (panel → çağrı)</text>
      {boxes.map((b) => (
        <g key={b.label}>
          <path d={"M310 186 C310 220 " + (b.x + 80) + " 210 " + (b.x + 80) + " 250"} stroke={b.c} strokeWidth="3" fill="none" />
          <rect x={b.x} y="250" width="160" height="56" rx="14" fill={b.c} />
          <text x={b.x + 80} y="284" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="700">{b.label}</text>
        </g>
      ))}
    </svg>
  );
}

function LiveStatus() {
  const { data, loading, error } = useLoad<any>("modules");
  const list: any[] = data?.modules || [];
  return (
    <section className="mx-auto max-w-6xl px-4 pt-16">
      <SectionHead eyebrow="Canlı durum" title="Modüllerin şu anki durumu" text="Bu bilgi doğrudan sunucudan gelir; yönetici bir modülü kapattığında burada da görünür." />
      {loading ? <p className="text-sm text-muted-foreground">Yükleniyor…</p> : error ? <p className="text-sm text-rose-600">Modül durumu şu an alınamadı.</p> : (
        <div className="grid gap-4 md:grid-cols-3">
          {list.map((m) => (
            <div key={m.id} className="flex items-center justify-between gap-3 rounded-2xl border bg-card p-5">
              <div><p className="font-bold">{m.name}</p><PanelBadge panel={m.kind} /></div>
              <span className={"inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold " + (m.enabled ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/15 text-amber-700 dark:text-amber-300")}><span className={"size-2 rounded-full " + (m.enabled ? "bg-emerald-500" : "bg-amber-500")} />{m.enabled ? "Açık" : "Satışa kapalı"}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function Modules() {
  return (
    <>
      <section className="bg-gradient-to-br from-emerald-50 via-background to-violet-100 dark:from-emerald-950/50 dark:via-background dark:to-violet-950">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-primary">Modüller & API</p>
            <h1 className="mt-2 text-4xl font-extrabold md:text-5xl">WHMCS'ten öğrenip sadeleştirdik</h1>
            <p className="mt-4 text-lg text-muted-foreground">WHMCS'in sunucu modülü ve harici API yapısını inceledik; alan adı, ürün eklentisi ve karmaşık sipariş akışını çıkarıp hosting için gereken çekirdeği bıraktık.</p>
          </div>
          <img src="https://devx.girginos.dev/api/img/15895989-ba69-4dea-8b37-2cffb3203756" alt="Veri merkezinde renkli ışıklı sunucu koridoru" className="aspect-[3/2] w-full rounded-3xl object-cover" />
        </div>
      </section>

      <LiveStatus />

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 md:grid-cols-[1fr_1.2fr]">
        <div>
          <SectionHead eyebrow="Mimari" title="Tek kayıt, takılabilir paneller" text="Uçlar panel ayrıntısını bilmez. Hizmetin paketindeki panel adı modules kaydında aranır ve o modülün komutu çalıştırılır; her işlem module_logs tablosuna yazılır." />
          <ul className="grid gap-2 text-sm text-muted-foreground">
            <li>• Her modül aynı dört işlevi uygular.</li>
            <li>• Durum geçişleri çekirdekte denetlenir (askıdaki hesap yeniden açılmaz).</li>
            <li>• Sunucu seçimi kapasiteye göre otomatik yapılır.</li>
          </ul>
        </div>
        <Reveal className="rounded-3xl border bg-card p-6"><Diagram /></Reveal>
      </section>

      <section className="bg-muted/50 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <SectionHead eyebrow="Modül işlevleri" title="WHMCS karşılıklarıyla panel komutları" />
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <div className="min-w-[820px]">
              <div className="grid grid-cols-[0.8fr_1.6fr_1fr_1.2fr_1.5fr] gap-3 border-b bg-muted px-5 py-3 text-xs font-bold uppercase text-muted-foreground">
                <span>Eylem</span><span>WHMCS</span><span>cPanel</span><span>Plesk</span><span>DirectAdmin</span>
              </div>
              {FUNCS.map((r) => (
                <div key={r[0]} className="grid grid-cols-[0.8fr_1.6fr_1fr_1.2fr_1.5fr] gap-3 border-b px-5 py-3 text-sm last:border-0">
                  <code className="font-bold text-primary">{r[0]}</code><span>{r[1]}</span><code>{r[2]}</code><code>{r[3]}</code><code>{r[4]}</code>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <SectionHead eyebrow="Uç haritası" title="Sistemdeki API uçları" text="Her uç yetkiyi kendi içinde denetler: müşteri yalnız kendi kayıtlarını görür, yönetici uçları rolü arar." />
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <div className="min-w-[760px]">
            <div className="grid grid-cols-[1fr_1.3fr_2fr_1.4fr] gap-3 border-b bg-muted px-5 py-3 text-xs font-bold uppercase text-muted-foreground">
              <span>Uç</span><span>Yöntem</span><span>WHMCS benzeri</span><span>Yetki</span>
            </div>
            {ENDPOINTS.map((r) => (
              <div key={r[0]} className="grid grid-cols-[1fr_1.3fr_2fr_1.4fr] gap-3 border-b px-5 py-3 text-sm last:border-0">
                <code className="font-bold text-primary">/{r[0]}</code><span className="text-muted-foreground">{r[1]}</span><span>{r[2]}</span><span>{r[3]}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-gradient-to-br from-violet-100 to-orange-50 py-20 dark:from-violet-950/60 dark:to-orange-950/30">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 md:grid-cols-2">
          <div>
            <SectionHead eyebrow="Genişletme" title="Yeni panel modülü eklemek" />
            <ol className="grid gap-3">
              {["modules kaydına panel adını ve dört komutu ekle.", "products ve servers uçlarındaki izinli panel listesine adı yaz.", "Ön yüzde PANELS sözlüğüne ad, renk ve giriş portunu ekle.", "Sunucuyu yönetim panelinden yeni panel türüyle tanımla."].map((t, i) => (
                <li key={t} className="flex gap-3 rounded-2xl border bg-card p-4 text-sm"><span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>{t}</li>
              ))}
            </ol>
          </div>
          <pre className="h-fit overflow-x-auto rounded-2xl bg-[#17132b] p-6 text-sm leading-relaxed text-violet-100"><code>{"var modules = map[string]module{\n  \"cpanel\": {\"cPanel / WHM\", map[string]string{\n    \"create\":    \"createacct\",\n    \"suspend\":   \"suspendacct\",\n    \"unsuspend\": \"unsuspendacct\",\n    \"terminate\": \"removeacct\",\n  }},\n  // \"cyberpanel\": {...} yeni modül\n}"}</code></pre>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <SectionHead eyebrow="Yol haritası" title="Sonraki geliştirmeler" />
        <div className="grid gap-5 md:grid-cols-4">
          {ROADMAP.map(([t, d, c], i) => (
            <Reveal key={t} delay={i * 0.06} className="h-full">
              <div className="h-full rounded-2xl border bg-card p-6">
                <span className={"inline-block size-3 rounded-full " + c} />
                <p className="mt-3 font-bold">{t}</p>
                <p className="mt-2 text-sm text-muted-foreground">{d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
    </>
  );
}
