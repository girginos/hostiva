import { ADMIN_BASE } from "./adminNav";

const B = "#" + ADMIN_BASE;
export const adminLink = {
  customer: (id: unknown, tab?: string) => `${B}/customers/${id}${tab ? "?tab=" + tab : ""}`,
  service: (id: unknown) => `${B}/services/${id}`,
  invoice: (id: unknown) => `${B}/invoices/${id}`,
  order: (id: unknown) => `${B}/orders/${id}`,
  server: (id: unknown, tab?: string) => `${B}/servers/${id}${tab ? "?tab=" + tab : ""}`,
  ticket: (id: unknown) => `${B}/tickets/${id}`,
};
