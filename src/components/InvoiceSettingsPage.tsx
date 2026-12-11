import { useLoad, Loading, ErrorBox } from "./common";
import { InvoiceSettings } from "./InvoiceSettings";
import type { P } from "./AdminShared";

// Fatura ayarları: faturalar listesinden ayrı, kendi sayfası var.
export function InvoiceSettingsPage({ onExpired }: P) {
  const { data, error, loading, reload } = useLoad<any>("admin-invoices", onExpired);
  if (loading && !data) return <Loading />;
  if (error && !data) return <ErrorBox message={error} retry={reload} />;
  return <InvoiceSettings onExpired={onExpired} bank={data?.bank || {}} billing={data?.billing || {}} reload={reload} />;
}
