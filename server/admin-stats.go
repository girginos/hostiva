package main

import (
	"fmt"
	"strconv"
	"strings"
	"time"
)

func str(v any) string { s, _ := v.(string); return strings.TrimSpace(s) }

func num(v any) float64 {
	switch t := v.(type) {
	case float64:
		return t
	case int:
		return float64(t)
	case int64:
		return float64(t)
	case string:
		f, _ := strconv.ParseFloat(strings.TrimSpace(t), 64)
		return f
	}
	return 0
}

func msg(s int, m string) Response { return Response{Status: s, Body: map[string]any{"error": m}} }

func Handle(req Request, db DB) Response {
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	if str(u["role"]) != "yonetici" {
		return msg(403, "Bu işlem için yetkiniz yok.")
	}
	if req.Method != "GET" {
		return msg(405, "Bu yöntem desteklenmiyor.")
	}
	st := map[string]int{}
	for _, s := range []string{"beklemede", "aktif", "askida", "feshedildi"} {
		c, _ := db.Count("services", map[string]any{"status": s})
		st[s] = c
	}
	mrr := 0.0
	active, _ := db.List("services", map[string]any{"status": "aktif"}, 1000, 0)
	aids := []any{}
	for _, s := range active {
		aids = append(aids, s["id"])
	}
	extra := map[string]float64{}
	if len(aids) > 0 {
		ars, _ := db.List("service_addons", map[string]any{"service_id": aids}, 1000, 0)
		for _, a := range ars {
			extra[fmt.Sprint(a["service_id"])] += num(a["amount"])
		}
	}
	for _, s := range active {
		t := num(s["amount"]) + extra[fmt.Sprint(s["id"])]
		if str(s["cycle"]) == "yillik" {
			mrr += t / 12
		} else {
			mrr += t
		}
	}
	unpaid := 0.0
	openInv, _ := db.List("invoices", map[string]any{"status": "odenmedi"}, 1000, 0)
	for _, i := range openInv {
		unpaid += num(i["amount"])
	}
	now := time.Now()
	start := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location()).AddDate(0, -5, 0)
	months := []string{}
	sums := map[string]float64{}
	for i := 0; i < 6; i++ {
		months = append(months, start.AddDate(0, i, 0).Format("2006-01"))
	}
	paid, _ := db.List("invoices", map[string]any{"status": "odendi", "paid_at": map[string]any{"gte": start.Format(time.RFC3339)}}, 1000, 0)
	for _, i := range paid {
		p := fmt.Sprint(i["paid_at"])
		if len(p) >= 7 {
			sums[p[:7]] += num(i["amount"])
		}
	}
	revenue := []map[string]any{}
	for _, m := range months {
		revenue = append(revenue, map[string]any{"month": m, "total": sums[m]})
	}
	clients := 0
	users, _ := db.Users()
	for _, x := range users {
		if str(x["role"]) != "yonetici" {
			clients++
		}
	}
	openT, _ := db.Count("tickets", map[string]any{"status": "acik"})
	prods, _ := db.Count("products", map[string]any{"active": true})
	srv, _ := db.Count("servers", map[string]any{})
	names := map[string]string{}
	for _, x := range users {
		n := str(x["name"])
		if n == "" {
			n = str(x["login"])
		}
		names[fmt.Sprint(x["id"])] = n
	}
	today := now.Format("2006-01-02")
	soon := now.AddDate(0, 0, 7).Format("2006-01-02")
	overdue := []map[string]any{}
	overdueCount, overdueTotal := 0, 0.0
	ods, _ := db.ListBy("invoices", map[string]any{"status": []any{"odenmedi", "bildirildi"}, "due_date": map[string]any{"lt": today}}, "due_date", 1000, 0)
	for _, i := range ods {
		overdueCount++
		overdueTotal += num(i["amount"])
		if len(overdue) < 5 {
			overdue = append(overdue, map[string]any{"id": i["id"], "number": i["number"], "user_name": names[fmt.Sprint(i["user_id"])], "user_id": i["user_id"], "amount": i["amount"], "due_date": i["due_date"], "status": i["status"]})
		}
	}
	notified, _ := db.Count("invoices", map[string]any{"status": "bildirildi"})
	dueSoon := []map[string]any{}
	dueSoonCount := 0
	for _, s := range active {
		d := str(s["next_due"])
		if len(d) >= 10 {
			d = d[:10]
		}
		if d >= today && d <= soon {
			dueSoonCount++
			if len(dueSoon) < 5 {
				dueSoon = append(dueSoon, map[string]any{"id": s["id"], "domain": s["domain"], "user_name": names[fmt.Sprint(s["user_id"])], "user_id": s["user_id"], "next_due": d})
			}
		}
	}
	susp := []map[string]any{}
	srows, _ := db.ListBy("services", map[string]any{"status": "askida"}, "-id", 5, 0)
	for _, s := range srows {
		susp = append(susp, map[string]any{"id": s["id"], "domain": s["domain"], "user_name": names[fmt.Sprint(s["user_id"])], "user_id": s["user_id"], "next_due": s["next_due"]})
	}
	alerts := map[string]any{"overdue": overdue, "overdue_count": overdueCount, "overdue_total": overdueTotal, "notified_count": notified, "due_soon": dueSoon, "due_soon_count": dueSoonCount, "suspended": susp}
	logs, _ := db.ListBy("module_logs", map[string]any{}, "-id", 8, 0)
	if logs == nil {
		logs = []map[string]any{}
	}
	return Response{Status: 200, Body: map[string]any{
		"services": st, "mrr": mrr, "unpaid_total": unpaid, "revenue": revenue,
		"clients": clients, "open_tickets": openT, "products": prods, "servers": srv, "logs": logs, "alerts": alerts,
	}}
}
