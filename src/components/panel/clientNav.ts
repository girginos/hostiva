import { LayoutDashboard, LifeBuoy, PackageCheck, Plus, Receipt, Server, UserRound } from "lucide-react";
import type { NavGroup } from "./PanelShell";

export const CLIENT_BASE = "/panel";

export const CLIENT_NAV: NavGroup[] = [
  {
    label: "Menü",
    items: [
      { k: "ozet", label: "Pano", icon: LayoutDashboard, href: "#/panel" },
      { k: "hizmetler", label: "Hizmetlerim", icon: Server, href: "#/panel/hizmetler" },
      { k: "yeni", label: "Yeni hizmet", icon: Plus, href: "#/panel/yeni-hizmet" },
      { k: "faturalar", label: "Faturalarım", icon: Receipt, href: "#/panel/faturalar" },
      { k: "siparisler", label: "Siparişlerim", icon: PackageCheck, href: "#/panel/siparisler" },
      { k: "destek", label: "Destek", icon: LifeBuoy, href: "#/panel/destek" },
      { k: "hesap", label: "Hesabım", icon: UserRound, href: "#/panel/hesap" },
    ],
  },
];
