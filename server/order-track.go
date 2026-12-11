package main

import (
	"fmt"
	"strings"
)

func str(v any) string { s, _ := v.(string); return strings.TrimSpace(s) }

func msg(s int, m string) Response { return Response{Status: s, Body: map[string]any{"error": m}} }

func ts(v any) string {
	if v == nil {
		return ""
	}
	return fmt.Sprint(v)
}

// derive: sipariş, fatura ve hizmet durumundan tek bir aşama ve zaman çizelgesi üretir.
func derive(o, inv, svc map[string]any) (string, string, []map[string]any) {
	ost := str(o["status"])
	ist, sst := "", ""
	if inv != nil {
		ist = str(inv["status"])
	}
	if svc != nil {
		sst = str(svc["status"])
	}
	cancelled := ost == "iptal" || ost == "iade" || ist == "iptal" || ist == "iade" || (sst != "" && sst != "beklemede" && sst != "aktif" && sst != "askida")
	paid := ist == "odendi" || sst == "aktif" || sst == "askida"
	cur := "beklemede"
	switch {
	case ost == "iade" || ist == "iade":
		cur = "iade"
	case cancelled:
		cur = "iptal"
	case sst == "aktif" || sst == "askida":
		cur = "aktif"
	case paid:
		cur = "kuruluyor"
	case ist == "odenmedi" || ist == "bildirildi":
		cur = "odeme_bekleniyor"
	}
	labels := map[string]string{"beklemede": "Beklemede", "odeme_bekleniyor": "Ödeme bekleniyor", "kuruluyor": "Kuruluyor", "aktif": "Aktif", "iptal": "İptal edildi", "iade": "İade edildi"}
	payDetail := "Havale/EFT ile ödeme bekleniyor."
	if ist == "bildirildi" {
		payDetail = "Ödeme bildiriminiz alındı, onay bekleniyor."
	}
	if paid {
		payDetail = "Ödemeniz onaylandı."
	}
	steps := []map[string]any{
		{"key": "alindi", "label": "Sipariş alındı", "detail": "Siparişiniz kaydedildi ve fatura kesildi.", "done": true, "at": ts(o["created_at"])},
		{"key": "odeme", "label": "Ödeme", "detail": payDetail, "done": paid, "at": func() string {
			if paid && inv != nil {
				return ts(inv["paid_at"])
			}
			return ""
		}()},
		{"key": "kurulum", "label": "Hesap kuruluyor", "detail": "Hosting hesabınız kontrol panelinde hazırlanıyor.", "done": cur == "aktif", "at": ""},
		{"key": "aktif", "label": "Hizmet aktif", "detail": "Hesabınız kullanıma hazır.", "done": cur == "aktif", "at": ""},
	}
	if cancelled {
		l := "Sipariş iptal edildi"
		if cur == "iade" {
			l = "Ödeme iade edildi"
		}
		steps = append(steps, map[string]any{"key": "iptal", "label": l, "detail": "Ayrıntı için destek talebi açabilirsiniz.", "done": true, "at": ""})
	}
	return cur, labels[cur], steps
}

func Handle(req Request, db DB) Response {
	if req.Method != "GET" {
		return msg(405, "Bu yöntem desteklenmiyor.")
	}
	code := strings.ToUpper(strings.TrimSpace(req.Query["tc"]))
	if code == "" {
		code = strings.ToUpper(strings.TrimSpace(req.Query["code"]))
	}
	if code != "" {
		email := strings.ToLower(strings.TrimSpace(req.Query["mail"]))
		if email == "" {
			email = strings.ToLower(strings.TrimSpace(req.Query["email"]))
		}
		notFound := msg(404, "Takip kodu ve e-posta ile eşleşen bir sipariş bulunamadı.")
		if len(code) < 10 || email == "" {
			return notFound
		}
		rows, _ := db.List("orders", map[string]any{"tracking_code": code}, 1, 0)
		if len(rows) == 0 || strings.ToLower(str(rows[0]["contact_email"])) != email {
			return notFound
		}
		o := rows[0]
		inv, _ := db.Get("invoices", o["invoice_id"])
		svc, _ := db.Get("services", o["service_id"])
		p, _ := db.Get("products", o["product_id"])
		cur, label, steps := derive(o, inv, svc)
		out := map[string]any{"status": cur, "status_label": label, "steps": steps, "product": "", "cycle": o["cycle"], "domain": o["domain"], "total": o["total"], "created_at": o["created_at"], "invoice_number": ""}
		if p != nil {
			out["product"] = p["name"]
		}
		if inv != nil {
			out["invoice_number"] = inv["number"]
			out["invoice_status"] = inv["status"]
		}
		return Response{Status: 200, Body: map[string]any{"order": out}}
	}
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	rows, _ := db.ListBy("orders", map[string]any{"user_id": u["id"]}, "-id", 200, 0)
	out := []map[string]any{}
	if len(rows) == 0 {
		return Response{Status: 200, Body: map[string]any{"orders": out}}
	}
	pids, iids, sids := []any{}, []any{}, []any{}
	for _, o := range rows {
		pids = append(pids, o["product_id"])
		iids = append(iids, o["invoice_id"])
		sids = append(sids, o["service_id"])
	}
	prods, _ := db.List("products", map[string]any{"id": pids}, 1000, 0)
	invs, _ := db.List("invoices", map[string]any{"id": iids}, 1000, 0)
	svcs, _ := db.List("services", map[string]any{"id": sids}, 1000, 0)
	pm, im, sm := map[string]map[string]any{}, map[string]map[string]any{}, map[string]map[string]any{}
	for _, x := range prods {
		pm[fmt.Sprint(x["id"])] = x
	}
	for _, x := range invs {
		im[fmt.Sprint(x["id"])] = x
	}
	for _, x := range svcs {
		sm[fmt.Sprint(x["id"])] = x
	}
	for _, o := range rows {
		inv, svc := im[fmt.Sprint(o["invoice_id"])], sm[fmt.Sprint(o["service_id"])]
		cur, label, steps := derive(o, inv, svc)
		row := map[string]any{"id": o["id"], "service_id": o["service_id"], "invoice_id": o["invoice_id"], "tracking_code": o["tracking_code"], "status": cur, "status_label": label, "steps": steps, "cycle": o["cycle"], "domain": o["domain"], "total": o["total"], "discount": o["discount"], "coupon_code": o["coupon_code"], "created_at": o["created_at"], "contact_email": o["contact_email"], "product": "", "invoice_number": ""}
		if p := pm[fmt.Sprint(o["product_id"])]; p != nil {
			row["product"] = p["name"]
		}
		if inv != nil {
			row["invoice_number"] = inv["number"]
			row["invoice_status"] = inv["status"]
			row["refunded_amount"] = inv["refunded_amount"]
		}
		out = append(out, row)
	}
	return Response{Status: 200, Body: map[string]any{"orders": out}}
}
