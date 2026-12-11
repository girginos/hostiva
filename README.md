# WHMCS gibi daha basit alan adı yazmanları olmadan

Built with Girginos AI Studio.

- Frontend: React (source: src/; built version: index.html)
- Backend: Go (server/*.go)

## Backend endpoints

Live address: `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/<endpoint>`

- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/auth` → server/auth.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/products` → server/products.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/order` → server/order.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/my` → server/my.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/tickets` → server/tickets.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/admin-stats` → server/admin-stats.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/admin-services` → server/admin-services.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/admin-invoices` → server/admin-invoices.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/servers` → server/servers.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/admin-clients` → server/admin-clients.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/panels` → server/panels.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/admin-billing` → server/admin-billing.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/order-track` → server/order-track.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/admin-orders` → server/admin-orders.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/admin-reports` → server/admin-reports.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/admin-search` → server/admin-search.go
- `https://devx.girginos.dev/api/fn/e6076946-28f5-4be9-a541-e1c349de21aa/modules` → server/modules.go

Endpoints run on the Girginos server in an isolated environment, with the project's database. GitHub Pages only hosts the frontend; the frontend calls these live endpoints.
