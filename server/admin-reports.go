package main

import (
	"fmt"
	"strconv"
	"strings"
	"time"
)

func str(v any) string {
	if v == nil {
		return ""
	}
	s, ok := v.(string)
	if !ok {
		s = fmt.Sprint(v)
	}
	return strings.TrimSpace(s)
}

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

func r2(f float64) float64 {
	if f < 0 {
		return -float64(int64(-f*100+0.5)) / 100
	}
	return float64(int64(f*100+0.5)) / 100
}

func ymd(v any) string {
	s := str(v)
	if len(s) >= 10 {
		return s[:10]
	}
	return s
}

// refundTaxOf: iadenin KDV payı; eski kayıtlarda (refund_tax boş) tutardan orantılı hesaplanır.
func refundTaxOf(i map[string]any) float64 {
	if t := num(i["refund_tax"]); t > 0 {
		return t
	}
	if a := num(i["amount"]); a > 0 && num(i["refunded_amount"]) > 0 {
		return r2(num(i["refunded_amount"]) * num(i["tax_amount"]) / a)
	}
	return 0
}

func sortDesc(rows []map[string]any, key string) {
	for i := 1; i < len(rows); i++ {
		for j := i; j > 0 && num(rows[j][key]) > num(rows[j-1][key]); j-- {
			rows[j], rows[j-1] = rows[j-1], rows[j]
		}
	}
}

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
	now := time.Now()
	monthStart := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, now.Location())
	period := req.Query["period"]
	var start, end time.Time
	label := ""
	switch period {
	case "gecen-ay":
		start = monthStart.AddDate(0, -1, 0)
		end = monthStart.Add(-time.Second)
		label = "Geçen ay"
	case "90-gun":
		start = time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, now.Location()).AddDate(0, 0, -89)
		end = now
		label = "Son 90 gün"
	case "yil":
		start = time.Date(now.Year(), 1, 1, 0, 0, 0, 0, now.Location())
		end = now
		label = "Bu yıl"
	default:
		period = "bu-ay"
		start = monthStart
		end = now
		label = "Bu ay"
	}
	rng := map[string]any{"gte": start.Format(time.RFC3339), "lte": end.Format(time.RFC3339)}

	paid, _ := db.List("invoices", map[string]any{"status": []any{"odendi", "iade"}, "paid_at": rng}, 1000, 0)
	collected, tax := 0.0, 0.0
	for _, i := range paid {
		collected += num(i["amount"])
		tax += num(i["tax_amount"])
	}
	refList, _ := db.List("invoices", map[string]any{"refunded_at": rng}, 1000, 0)
	refunded, refTax := 0.0, 0.0
	for _, i := range refList {
		refunded += num(i["refunded_amount"])
		refTax += refundTaxOf(i)
	}

	today := now.Format("2006-01-02")
	todayT, _ := time.Parse("2006-01-02", today)
	open, _ := db.List("invoices", map[string]any{"status": []any{"odenmedi", "bildirildi"}}, 1000, 0)
	pending, overdue := 0.0, 0.0
	pendingN, overdueN := 0, 0
	late := []map[string]any{}
	for _, i := range open {
		d := ymd(i["due_date"])
		dd, perr := time.Parse("2006-01-02", d)
		if perr == nil && d < today {
			overdue += num(i["amount"])
			overdueN++
			late = append(late, map[string]any{"inv": i, "days": float64(int(todayT.Sub(dd).Hours() / 24))})
		} else {
			pending += num(i["amount"])
			pendingN++
		}
	}
	sortDesc(late, "days")

	users, _ := db.Users()
	names := map[string]string{}
	for _, x := range users {
		n := str(x["name"])
		if n == "" {
			n = str(x["login"])
		}
		names[fmt.Sprint(x["id"])] = n
	}
	nameOf := func(v any) string {
		if n := names[fmt.Sprint(v)]; n != "" {
			return n
		}
		return "—"
	}

	lateOut := []map[string]any{}
	for i, l := range late {
		if i >= 50 {
			break
		}
		inv, _ := l["inv"].(map[string]any)
		lateOut = append(lateOut, map[string]any{"id": inv["id"], "number": str(inv["number"]), "client": nameOf(inv["user_id"]), "days": l["days"], "amount": num(inv["amount"]), "due_date": ymd(inv["due_date"])})
	}

	svcIDs := []any{}
	seen := map[string]bool{}
	for _, i := range paid {
		if i["service_id"] == nil {
			continue
		}
		k := fmt.Sprint(i["service_id"])
		if !seen[k] {
			seen[k] = true
			svcIDs = append(svcIDs, i["service_id"])
		}
	}
	svcProd := map[string]string{}
	prodIDs := []any{}
	if len(svcIDs) > 0 {
		svcs, _ := db.List("services", map[string]any{"id": svcIDs}, 1000, 0)
		pseen := map[string]bool{}
		for _, s := range svcs {
			p := fmt.Sprint(s["product_id"])
			svcProd[fmt.Sprint(s["id"])] = p
			if !pseen[p] {
				pseen[p] = true
				prodIDs = append(prodIDs, s["product_id"])
			}
		}
	}
	prodInfo := map[string]map[string]any{}
	if len(prodIDs) > 0 {
		ps, _ := db.List("products", map[string]any{"id": prodIDs}, 1000, 0)
		for _, p := range ps {
			prodInfo[fmt.Sprint(p["id"])] = p
		}
	}
	byProd := map[string]float64{}
	byProdN := map[string]int{}
	byPanel := map[string]float64{}
	for _, i := range paid {
		kept := num(i["amount"]) - num(i["refunded_amount"])
		pn, pl := "Diğer", "diger"
		if p := prodInfo[svcProd[fmt.Sprint(i["service_id"])]]; p != nil {
			pn = str(p["name"])
			pl = str(p["panel"])
		}
		byProd[pn] += kept
		byProdN[pn]++
		byPanel[pl] += kept
	}
	prodOut := []map[string]any{}
	for k, v := range byProd {
		prodOut = append(prodOut, map[string]any{"name": k, "total": r2(v), "count": byProdN[k]})
	}
	sortDesc(prodOut, "total")
	panelOut := []map[string]any{}
	for k, v := range byPanel {
		panelOut = append(panelOut, map[string]any{"panel": k, "total": r2(v)})
	}
	sortDesc(panelOut, "total")

	cs := monthStart.AddDate(0, -5, 0)
	months := 6
	if period == "yil" {
		cs = time.Date(now.Year(), 1, 1, 0, 0, 0, 0, now.Location())
		months = 12
	}
	sums := map[string]float64{}
	refSums := map[string]float64{}
	chartInv, _ := db.List("invoices", map[string]any{"status": []any{"odendi", "iade"}, "paid_at": map[string]any{"gte": cs.Format(time.RFC3339)}}, 1000, 0)
	for _, i := range chartInv {
		p := str(i["paid_at"])
		if len(p) >= 7 {
			sums[p[:7]] += num(i["amount"])
		}
	}
	chartRef, _ := db.List("invoices", map[string]any{"refunded_at": map[string]any{"gte": cs.Format(time.RFC3339)}}, 1000, 0)
	for _, i := range chartRef {
		p := str(i["refunded_at"])
		if len(p) >= 7 {
			refSums[p[:7]] += num(i["refunded_amount"])
		}
	}
	chart := []map[string]any{}
	for i := 0; i < months; i++ {
		m := cs.AddDate(0, i, 0).Format("2006-01")
		chart = append(chart, map[string]any{"month": m, "gross": r2(sums[m]), "refunded": r2(refSums[m]), "total": r2(sums[m] - refSums[m])})
	}

	ords, _ := db.List("orders", map[string]any{"created_at": rng}, 1000, 0)
	cUse := map[string]int{}
	cDisc := map[string]float64{}
	newOrders := 0
	for _, o := range ords {
		if str(o["status"]) == "iptal" {
			continue
		}
		newOrders++
		if c := str(o["coupon_code"]); c != "" {
			cUse[c]++
			cDisc[c] += num(o["discount"])
		}
	}
	coupons := []map[string]any{}
	for k, v := range cUse {
		coupons = append(coupons, map[string]any{"code": k, "uses": v, "discount": r2(cDisc[k])})
	}
	sortDesc(coupons, "uses")

	pays := []map[string]any{}
	for _, i := range paid {
		pays = append(pays, map[string]any{
			"number": str(i["number"]), "client": nameOf(i["user_id"]), "paid_at": ymd(i["paid_at"]),
			"subtotal": num(i["subtotal"]), "tax": num(i["tax_amount"]), "amount": num(i["amount"]),
			"refunded": num(i["refunded_amount"]), "refund_tax": refundTaxOf(i), "net_amount": r2(num(i["amount"]) - num(i["refunded_amount"])), "net_tax": r2(num(i["tax_amount"]) - refundTaxOf(i)), "status": str(i["status"]),
		})
	}

	return Response{Status: 200, Body: map[string]any{
		"period": period, "label": label, "from": start.Format("2006-01-02"), "to": end.Format("2006-01-02"),
		"collected": r2(collected), "refunded": r2(refunded), "balance": r2(collected - refunded), "tax": r2(tax), "refund_tax": r2(refTax), "net_tax": r2(tax - refTax),
		"pending": r2(pending), "pending_count": pendingN, "overdue": r2(overdue), "overdue_count": overdueN,
		"paid_count": len(paid), "new_orders": newOrders,
		"chart": chart, "by_product": prodOut, "by_panel": panelOut, "overdue_list": lateOut,
		"coupons": coupons, "payments": pays,
	}}
}
