import { motion } from "motion/react";
import { ArrowRight, Receipt, Puzzle, LifeBuoy, LayoutDashboard, Moon, Code2, ShoppingCart, CreditCard, Zap, CheckCircle2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Reveal, SectionHead } from "./common";

const PANEL_CARDS = [
  { name: "cPanel / WHM", tone: "from-orange-500 to-amber-400", calls: ["createacct", "suspendacct", "removeacct"], text: "WHM API 1 ile hesap açma, askıya alma ve kaldırma." },
  { name: "Plesk", tone: "from-sky-500 to-cyan-400", calls: ["webspace add", "webspace set", "webspace del"], text: "Plesk XML/REST API ile abonelik yönetimi." },
  { name: "DirectAdmin", tone: "from-emerald-500 to-lime-400", calls: ["CMD_API_ACCOUNT_USER", "CMD_API_SELECT_USERS"], text: "DirectAdmin API ile kullanıcı yaşam döngüsü." },
];

const FEATURES = [
  { icon: Receipt, title: "Otomatik fatura", text: "Sipariş anında fatura numarası üretilir; ödeme onaylanınca hizmetin bir sonraki vade tarihi döngüye göre ileri alınır.", cls: "md:col-span-2 bg-violet-500/10", ic: "text-violet-600 dark:text-violet-300" },
  { icon: Puzzle, title: "Panel modülleri", text: "Her panel aynı dört işlevi uygular. Yeni panel eklemek tek kayıt satırıdır.", cls: "bg-orange-500/10", ic: "text-orange-600 dark:text-orange-300" },
  { icon: LifeBuoy, title: "Destek talepleri", text: "Teknik, fatura ve satış bölümleri; öncelik ve yazışma geçmişi.", cls: "bg-sky-500/10", ic: "text-sky-600 dark:text-sky-300" },
  { icon: LayoutDashboard, title: "İki ayrı panel", text: "Müşteri yalnız kendi hizmet, fatura ve taleplerini görür; yönetici her şeyi uçtan yetki denetimiyle yönetir.", cls: "md:col-span-2 bg-fuchsia-500/10", ic: "text-fuchsia-600 dark:text-fuchsia-300" },
  { icon: Code2, title: "WHMCS benzeri API", text: "GetClients, AddOrder, UpdateInvoice gibi çağrıların sade karşılıkları.", cls: "bg-emerald-500/10", ic: "text-emerald-600 dark:text-emerald-300" },
  { icon: Moon, title: "Karanlık mod", text: "Gece nöbetindeki destek ekibi için göz yormayan tema.", cls: "bg-amber-500/10", ic: "text-amber-600 dark:text-amber-300" },
];

const STEPS = [
  { icon: ShoppingCart, title: "Sipariş", text: "Müşteri paket, alan adı ve ödeme döngüsünü seçer. Tutar sunucuda paketten hesaplanır." },
  { icon: Receipt, title: "Fatura", text: "Tekil fatura numarası ve vade tarihiyle ödenmemiş fatura oluşur." },
  { icon: CreditCard, title: "Ödeme onayı", text: "Yönetici havale/EFT'yi doğrulayıp faturayı ödendi olarak işaretler." },
  { icon: Zap, title: "Modül açılışı", text: "Yönetici \"Hesap oluştur\" ile panel modülünü çalıştırır; hizmet aktif olur ve günlüğe yazılır." },
];

const FAQ = [
  ["Alan adı tescili yapılabiliyor mu?", "Hayır, bilinçli olarak yok. Hostiva yalnız hosting hizmetlerini yönetir; alan adı müşterinin mevcut kayıt firmasında kalır, siparişte yalnız hangi alan adı için hosting açılacağı yazılır."],
  ["Hangi kontrol panelleri destekleniyor?", "cPanel/WHM, Plesk ve DirectAdmin modülleri tanımlıdır. Her modül hesap oluşturma, askıya alma, askıdan çıkarma ve fesih işlevlerini aynı adlarla sunar."],
  ["Modül eylemleri sunucuda gerçekten hesap açıyor mu?", "Yönetim panelindeki «Panel bağlantıları» bölümünden cPanel/WHM, Plesk veya DirectAdmin sunucunuzu API anahtarıyla bağlarsınız; bağlantı test edilir, panelden paket adları çekilir ve işlemler günlüğe yazılır. Anahtar şifreli saklanır, ekranda gösterilmez."],
  ["Müşteriler başkalarının bilgilerini görebilir mi?", "Hayır. Her uç oturumdaki kullanıcıyı denetler; müşteri yalnız kendi kullanıcı numarasına bağlı kayıtları alır, yönetici uçları rol denetimi yapar."],
  ["Ödeme altyapısı var mı?", "Kart ile tahsilat yapılmaz. Müşteri fatura detayındaki adımları izler: tutarı banka hesabına gönderir, açıklamaya fatura numarasını yazar, «Ödeme bildirdim» ile dekont notunu iletir; yönetici onaylayınca fatura ödenir ve askıdaki hizmet açılır. Ödeme ağ geçidi ileride ayrı modül olarak eklenebilir."],
  ["Sunucu kapasitesi nasıl denetleniyor?", "Her sunucunun en çok hesap sayısı vardır. Sipariş, paketin panel türündeki en boş sunucuya atanır; o türdeki tüm sunucular doluysa sipariş alınmaz ve Paketler sayfasında «Kapasite doldu» görünür."],
  ["İndirim kodu ve eklenti var mı?", "Evet. Yüzde veya sabit tutarlı, tarih aralığı ve kullanım sınırı olan indirim kodları ile ek IP, yedek, SSL ve ek disk gibi eklentiler siparişte seçilir. Tutarlar sunucuda hesaplanır, KDV ayrıca gösterilir."],
  ["Faturalama ve hatırlatmalar nasıl çalışır?", "Vadeye kalan gün sayısı ve askıya alma günü yönetim panelinden ayarlanır. Zamanlanmış görev olmadığı için faturalama yönetici paneli açılınca veya «Faturalamayı çalıştır» ile tetiklenir. Hatırlatmalar e-posta değil, müşterinin Destek sekmesine bildirim olarak düşer."],
  ["Raporlar ve iade işlemleri var mı?", "Yönetimde tahsilat, KDV, geciken fatura ve indirim kullanımı raporları ile CSV dışa aktarma vardır. İptal ve iade işlemleri kayıt olarak tutulur; iade gerçek para göndermez, ödeme ekibi ayrıca yapar."],
];

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-violet-100 via-background to-orange-50 dark:from-violet-950 dark:via-background dark:to-fuchsia-950">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 md:grid-cols-2 md:py-24">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <span className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-bold text-primary">Alan adı yazmanı yok · sadece hosting</span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight md:text-6xl">
              Hosting işinizi <span className="bg-gradient-to-r from-violet-600 via-fuchsia-500 to-orange-500 bg-clip-text text-transparent">tek panelden</span> yönetin.
            </h1>
            <p className="mt-5 max-w-lg text-lg text-muted-foreground">Müşteriler, siparişler, faturalar, destek talepleri ve cPanel · Plesk · DirectAdmin modülleri. WHMCS'in hosting tarafını sade ve genişletilebilir biçimde.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#/paketler"><Button size="lg">Paketleri incele <ArrowRight className="size-4" /></Button></a>
              <a href="#/moduller"><Button size="lg" variant="outline">Modül mimarisi</Button></a>
            </div>
          </motion.div>
          <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, delay: 0.1 }} className="relative">
            <img src="https://devx.girginos.dev/api/img/5465f238-e345-454b-a2a9-5cce23f564d9" alt="Renkli ışıklarla aydınlatılmış hosting sunucu kabinleri" className="aspect-[3/2] w-full rounded-3xl object-cover shadow-2xl shadow-violet-500/20" />
            <div className="absolute -bottom-5 left-5 flex gap-2 rounded-2xl border bg-card p-3 shadow-lg">
              {["cPanel", "Plesk", "DirectAdmin"].map((p) => <span key={p} className="rounded-lg bg-muted px-2.5 py-1 text-xs font-bold">{p}</span>)}
            </div>
          </motion.div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <SectionHead eyebrow="Kontrol paneli modülleri" title="Üç panel, aynı dört işlev" text="Her modül WHMCS sunucu modüllerindeki CreateAccount, SuspendAccount, UnsuspendAccount ve TerminateAccount mantığını izler." />
        <div className="grid gap-5 md:grid-cols-3">
          {PANEL_CARDS.map((p, i) => (
            <Reveal key={p.name} delay={i * 0.08} className="h-full">
              <div className="flex h-full flex-col overflow-hidden rounded-2xl border bg-card">
                <div className={"h-2 bg-gradient-to-r " + p.tone} />
                <div className="flex flex-1 flex-col p-6">
                  <h3 className="text-lg font-bold">{p.name}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{p.text}</p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-5">
                    {p.calls.map((c) => <code key={c} className="rounded-md bg-muted px-2 py-1 text-xs">{c}</code>)}
                  </div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="bg-muted/50 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <SectionHead eyebrow="Neler var" title="Bir hosting firmasının günlük işi" center />
          <div className="grid gap-5 md:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={i * 0.05} className={"h-full " + (f.cls.includes("col-span-2") ? "md:col-span-2" : "")}>
                <div className={"h-full rounded-2xl border bg-card p-6 " + f.cls.replace("md:col-span-2 ", "")}>
                  <f.icon className={"size-7 " + f.ic} />
                  <h3 className="mt-4 text-lg font-bold">{f.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <SectionHead eyebrow="Nasıl çalışır" title="Siparişten açık hesaba dört adım" />
        <ol className="grid gap-6 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.08} className="h-full">
              <li className="relative h-full rounded-2xl border bg-card p-6">
                <span className="absolute right-5 top-5 text-4xl font-extrabold text-muted">0{i + 1}</span>
                <div className="grid size-11 place-items-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white"><s.icon className="size-5" /></div>
                <h3 className="mt-4 font-bold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
              </li>
            </Reveal>
          ))}
        </ol>
      </section>

      <section className="bg-gradient-to-br from-fuchsia-50 to-sky-50 py-20 dark:from-fuchsia-950/40 dark:to-sky-950/40">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 md:grid-cols-2">
          <Reveal>
            <img src="https://devx.girginos.dev/api/img/e5d05f06-0c6e-4c48-a3d9-026ac5795b86" alt="Destek ekibi masada müşteri taleplerini yanıtlıyor" loading="lazy" className="aspect-[3/2] w-full rounded-3xl object-cover" />
          </Reveal>
          <div>
            <SectionHead eyebrow="Bağımsız paneller" title="Yönetici ve müşteri ayrı ekranda" />
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { t: "Yönetici paneli", items: ["Gelir grafiği ve gösterge", "Hizmet modül eylemleri", "Fatura onayı ve yenileme", "Müşteri, paket, sunucu"] },
                { t: "Müşteri paneli", items: ["Hizmetlerim ve vade", "Panel giriş adresi", "Faturalarım", "Destek talepleri"] },
              ].map((c) => (
                <div key={c.t} className="h-full rounded-2xl border bg-card p-5">
                  <p className="font-bold">{c.t}</p>
                  <ul className="mt-3 grid gap-2 text-sm">
                    {c.items.map((x) => <li key={x} className="flex gap-2"><Check className="size-4 shrink-0 text-emerald-500" />{x}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="grid items-center gap-10 md:grid-cols-[1fr_1.2fr]">
          <Reveal><img src="https://devx.girginos.dev/api/img/ff37ca13-91cd-4764-8b79-20dd76299bad" alt="Küçük ajans sahibi dizüstü bilgisayarında müşteri sitelerini yönetiyor" loading="lazy" className="aspect-square w-full rounded-3xl object-cover" /></Reveal>
          <div>
            <SectionHead eyebrow="Kimler için" title="Alan adı satmayan hosting sağlayıcıları" />
            <div className="grid gap-3">
              {[
                ["Ajanslar", "Müşteri sitelerini kendi sunucusunda barındırıp yıllık faturalayan web ajansları."],
                ["Küçük hosting firmaları", "Birkaç cPanel veya DirectAdmin sunucusu işleten, WHMCS'i fazla bulan ekipler."],
                ["Serbest geliştiriciler", "Plesk üzerinde onlarca küçük işletme sitesini düzenli tahsilatla yöneten geliştiriciler."],
              ].map(([t, d]) => (
                <div key={t} className="flex gap-4 rounded-2xl border bg-card p-5">
                  <CheckCircle2 className="size-6 shrink-0 text-primary" />
                  <div><p className="font-bold">{t}</p><p className="text-sm text-muted-foreground">{d}</p></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-muted/50 py-20">
        <div className="mx-auto max-w-3xl px-4">
          <SectionHead eyebrow="Sık sorulanlar" title="Merak edilenler" center />
          <Accordion type="single" collapsible className="rounded-2xl border bg-card px-5">
            {FAQ.map(([q, a], i) => (
              <AccordionItem key={q} value={"f" + i}>
                <AccordionTrigger className="text-left font-semibold">{q}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground">{a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="rounded-3xl bg-gradient-to-r from-violet-700 via-fuchsia-600 to-orange-500 p-10 text-center text-white md:p-14">
          <h2 className="text-3xl font-extrabold md:text-4xl">İlk hosting hizmetinizi birkaç dakikada başlatın</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/90">Paketi seçin, alan adınızı yazın; fatura ve hizmet kaydı hemen oluşsun.</p>
          <a href="#/paketler" className="mt-7 inline-block"><Button size="lg" className="bg-white text-violet-800 hover:bg-white/90">Paketlere git <ArrowRight className="size-4" /></Button></a>
        </div>
      </section>
    </>
  );
}
