package main

import (
	"fmt"
	"strconv"
	"strings"
	"time"
)

func str(v any) string { s, _ := v.(string); return strings.TrimSpace(s) }

func msg(s int, m string) Response { return Response{Status: s, Body: map[string]any{"error": m}} }

func ten(v any) string {
	if v == nil {
		return ""
	}
	s := fmt.Sprint(v)
	if len(s) >= 10 {
		return s[:10]
	}
	return s
}

// stage: sipariş, fatura ve hizmet durumundan tek bir aşama üretir.
func stage(o, inv, svc map[string]any) string {
	ost := str(o["status"])
	ist, sst := "", ""
	if inv != nil {
		ist = str(inv["status"])
	}
	if svc != nil {
		sst = str(svc["status"])
	}
	switch {
	case ost == "iade" || ist == "iade":
		return "iade"
	case ost == "iptal" || ist == "iptal" || (sst != "" && sst != "beklemede" && sst != "aktif" && sst != "askida"):
		return "iptal"
	case sst == "aktif" || sst == "askida":
		return "aktif"
	case ist == "odendi":
		return "kuruluyor"
	case ist == "odenmedi" || ist == "bildirildi":
		return "odeme_bekleniyor"
	}
	return "beklemede"
}

func idSet(rows []map[string]any, key string) []any {
	seen := map[string]bool{}
	out := []any{}
	for _, r := range rows {
		if r[key] == nil {
			continue
		}
		k := fmt.Sprint(r[key])
		if !seen[k] {
			seen[k] = true
			out = append(out, r[key])
		}
	}
	return out
}

func index(rows []map[string]any) map[string]map[string]any {
	m := map[string]map[string]any{}
	for _, r := range rows {
		m[fmt.Sprint(r["id"])] = r
	}
	return m
}

func Handle(req Request, db DB) Response {
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	if str(u["role"]) != "yonetici" {
		return msg(403, "Bu işlem için yönetici yetkisi gerekir.")
	}
	switch req.Method {
	case "GET":
		return list(req, db)
	case "PUT":
		return update(req, db)
	}
	return msg(405, "Bu yöntem desteklenmiyor.")
}

func names(db DB) map[string]string {
	out := map[string]string{}
	us, _ := db.Users()
	for _, x := range us {
		n := str(x["name"])
		if n == "" {
			n = str(x["login"])
		}
		out[fmt.Sprint(x["id"])] = n
	}
	return out
}

func list(req Request, db DB) Response {
	rows, _ := db.ListBy("orders", map[string]any{}, "-id", 1000, 0)
	pids, iids, sids := idSet(rows, "product_id"), idSet(rows, "invoice_id"), idSet(rows, "service_id")
	pm, im, sm := map[string]map[string]any{}, map[string]map[string]any{}, map[string]map[string]any{}
	if len(pids) > 0 {
		r, _ := db.List("products", map[string]any{"id": pids}, 1000, 0)
		pm = index(r)
	}
	if len(iids) > 0 {
		r, _ := db.List("invoices", map[string]any{"id": iids}, 1000, 0)
		im = index(r)
	}
	if len(sids) > 0 {
		r, _ := db.List("services", map[string]any{"id": sids}, 1000, 0)
		sm = index(r)
	}
	nm := names(db)
	if idq := req.Query["id"]; idq != "" {
		id, _ := strconv.ParseInt(idq, 10, 64)
		o, _ := db.Get("orders", id)
		if o == nil {
			return msg(404, "Sipariş bulunamadı.")
		}
		var inv, svc, prod map[string]any
		inv, _ = db.Get("invoices", o["invoice_id"])
		svc, _ = db.Get("services", o["service_id"])
		prod, _ = db.Get("products", o["product_id"])
		items := []map[string]any{}
		if inv != nil {
			items, _ = db.List("invoice_items", map[string]any{"invoice_id": inv["id"]}, 100, 0)
		}
		addons := []map[string]any{}
		if svc != nil {
			addons, _ = db.List("service_addons", map[string]any{"service_id": svc["id"]}, 100, 0)
			if addons == nil {
				addons = []map[string]any{}
			}
		}
		out := map[string]any{"addons": addons, "order": o, "invoice": inv, "service": svc, "product": prod, "items": items,
			"customer": nm[fmt.Sprint(o["user_id"])], "stage": stage(o, inv, svc)}
		return Response{Status: 200, Body: out}
	}
	q := strings.ToLower(strings.TrimSpace(req.Query["q"]))
	stF, prF := req.Query["status"], req.Query["product"]
	from, to := req.Query["from"], req.Query["to"]
	all := []map[string]any{}
	for _, o := range rows {
		inv, svc := im[fmt.Sprint(o["invoice_id"])], sm[fmt.Sprint(o["service_id"])]
		st := stage(o, inv, svc)
		if stF != "" && stF != "all" && stF != st {
			continue
		}
		if prF != "" && prF != "all" && prF != fmt.Sprint(o["product_id"]) {
			continue
		}
		d := ten(o["created_at"])
		if from != "" && d < from {
			continue
		}
		if to != "" && d > to {
			continue
		}
		cust := nm[fmt.Sprint(o["user_id"])]
		if q != "" {
			hay := strings.ToLower(cust + " " + str(o["domain"]) + " " + str(o["tracking_code"]) + " " + str(o["contact_email"]))
			if !strings.Contains(hay, q) {
				continue
			}
		}
		pn := ""
		if p := pm[fmt.Sprint(o["product_id"])]; p != nil {
			pn = str(p["name"])
		}
		no := ""
		if inv != nil {
			no = str(inv["number"])
		}
		all = append(all, map[string]any{"id": o["id"], "customer": cust, "product": pn, "cycle": o["cycle"], "domain": o["domain"],
			"total": o["total"], "stage": st, "created_at": o["created_at"], "tracking_code": o["tracking_code"], "invoice_number": no, "invoice_id": o["invoice_id"], "user_id": o["user_id"], "service_id": o["service_id"]})
	}
	page, _ := strconv.Atoi(req.Query["page"])
	if page < 1 {
		page = 1
	}
	size := 15
	if req.Query["all"] == "1" {
		size = 1000
	}
	start := (page - 1) * size
	if start > len(all) {
		start = len(all)
	}
	end := start + size
	if end > len(all) {
		end = len(all)
	}
	prods, _ := db.List("products", map[string]any{}, 200, 0)
	plist := []map[string]any{}
	for _, p := range prods {
		plist = append(plist, map[string]any{"id": p["id"], "name": p["name"]})
	}
	return Response{Status: 200, Body: map[string]any{"orders": all[start:end], "total": len(all), "page": page, "page_size": size, "products": plist}}
}

func update(req Request, db DB) Response {
	id, _ := strconv.ParseInt(req.Query["id"], 10, 64)
	if id <= 0 {
		return msg(400, "Sipariş numarası eksik.")
	}
	o, _ := db.Get("orders", id)
	if o == nil {
		return msg(404, "Sipariş bulunamadı.")
	}
	b, _ := req.Body.(map[string]any)
	switch str(b["action"]) {
	case "note":
		n := str(b["note"])
		if n == "" {
			return msg(400, "Not boş olamaz.")
		}
		if len([]rune(n)) > 1000 {
			return msg(400, "Not en fazla 1000 karakter olabilir.")
		}
		line := time.Now().Format("02.01.2006 15:04") + " — " + n
		prev := str(o["admin_note"])
		if prev != "" {
			line = prev + "\n" + line
		}
		row, err := db.Update("orders", id, map[string]any{"admin_note": line})
		if err != nil {
			return msg(500, "Not kaydedilemedi.")
		}
		return Response{Status: 200, Body: map[string]any{"order": row}}
	}
	return msg(400, "Geçersiz işlem.")
}
