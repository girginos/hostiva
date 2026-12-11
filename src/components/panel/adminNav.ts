import { Settings2, Boxes, ChartColumn, HardDrive, LayoutDashboard, LifeBuoy, Plug, Puzzle, Receipt, Server, ShoppingBag, TicketPercent, UserRound, Users } from "lucide-react";
import type { NavGroup } from "./PanelShell";

export const ADMIN_BASE = "/manage-7lo5hxi5in";
const B = "#" + ADMIN_BASE;

export const ADMIN_NAV: NavGroup[] = [
  { label: "Genel", items: [{ k: "gosterge", label: "Gösterge", icon: LayoutDashboard, href: B }] },
  {
    label: "Satış",
    items: [
      { k: "musteriler", label: "Müşteriler", icon: Users, href: B + "/musteriler" },
      { k: "hizmetler", label: "Hizmetler", icon: Server, href: B + "/hizmetler" },
      { k: "siparisler", label: "Siparişler", icon: ShoppingBag, href: B + "/siparisler" },
      { k: "faturalar", label: "Faturalar", icon: Receipt, href: B + "/faturalar" },
      { k: "destek", label: "Destek", icon: LifeBuoy, href: B + "/destek" },
    ],
  },
  {
    label: "Katalog ve altyapı",
    items: [
      { k: "paketler", label: "Paketler", icon: Boxes, href: B + "/paketler" },
      { k: "kodlar", label: "Kodlar ve eklentiler", icon: TicketPercent, href: B + "/kodlar" },
      { k: "sunucular", label: "Sunucular", icon: HardDrive, href: B + "/sunucular" },
      { k: "paneller", label: "Panel bağlantıları", icon: Plug, href: B + "/paneller" },
      { k: "moduller", label: "Modüller", icon: Puzzle, href: B + "/moduller" },
    ],
  },
  {
    label: "Analiz ve ayar",
    items: [
      { k: "raporlar", label: "Raporlar", icon: ChartColumn, href: B + "/raporlar" },
      { k: "fatura-ayarlari", label: "Fatura ayarları", icon: Settings2, href: B + "/fatura-ayarlari" },
      { k: "hesap", label: "Hesap", icon: UserRound, href: B + "/hesap" },
    ],
  },
];
