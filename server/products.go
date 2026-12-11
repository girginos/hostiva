package main

import (
	"fmt"
	"strconv"
	"strings"
)

var allowedPanels = map[string]bool{"cpanel": true, "plesk": true, "directadmin": true}

var allowedCats = map[string]bool{"cpanel": true, "plesk": true, "wordpress": true, "nodejs": true, "reseller": true, "directadmin": true}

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

func productData(b map[string]any) (map[string]any, string) {
	name := str(b["name"])
	if len([]rune(name)) < 2 {
		return nil, "Paket adı en az 2 karakter olmalı."
	}
	panel := str(b["panel"])
	if !allowedPanels[panel] {
		return nil, "Geçerli bir kontrol paneli seçin."
	}
	cat := str(b["category"])
	if cat == "" {
		cat = panel
	}
	if !allowedCats[cat] {
		return nil, "Geçerli bir paket kategorisi seçin."
	}
	ra := int64(num(b["reseller_accounts"]))
	if cat == "reseller" && ra < 1 {
		return nil, "Reseller paketinde hesap sınırı en az 1 olmalı."
	}
	if cat == "reseller" && panel != "cpanel" && str(b["panel_plan"]) == "" {
		return nil, "Plesk ve DirectAdmin reseller paketinde panel paket adı zorunlu."
	}
	if cat != "reseller" {
		ra = 0
	}
	nv, wc := str(b["node_version"]), str(b["wp_cache"])
	if cat != "nodejs" {
		nv = ""
	}
	if cat != "wordpress" {
		wc = ""
	}
	pm := num(b["price_monthly"])
	py := num(b["price_yearly"])
	if pm <= 0 {
		return nil, "Aylık fiyat sıfırdan büyük olmalı."
	}
	if py <= 0 {
		py = pm * 10
	}
	ints := map[string]int64{}
	for _, k := range []string{"disk_gb", "bandwidth_gb", "sites", "emails"} {
		v := int64(num(b[k]))
		if v < 0 {
			return nil, "Kaynak değerleri negatif olamaz."
		}
		ints[k] = v
	}
	if ints["disk_gb"] < 1 || ints["sites"] < 1 {
		return nil, "Disk ve site sayısı en az 1 olmalı."
	}
	img := str(b["image_url"])
	if img != "" && !strings.HasPrefix(img, "https://") && !strings.HasPrefix(img, "http://") {
		return nil, "Görsel adresi http:// veya https:// ile başlamalı."
	}
	if len(img) > 500 {
		return nil, "Görsel adresi çok uzun."
	}
	featured, _ := b["featured"].(bool)
	active, ok := b["active"].(bool)
	if !ok {
		active = true
	}
	return map[string]any{
		"name": name, "panel": panel, "category": cat, "panel_plan": str(b["panel_plan"]), "node_version": nv, "wp_cache": wc, "reseller_accounts": ra, "description": str(b["description"]), "image_url": img,
		"disk_gb": ints["disk_gb"], "bandwidth_gb": ints["bandwidth_gb"], "sites": ints["sites"], "emails": ints["emails"],
		"price_monthly": pm, "price_yearly": py, "featured": featured, "active": active,
	}, ""
}

func moduleOff(db DB, kind string) (string, bool) {
	rows, _ := db.List("modules", map[string]any{"kind": kind}, 1, 0)
	if len(rows) == 0 {
		return kind, false
	}
	en, _ := rows[0]["enabled"].(bool)
	return str(rows[0]["name"]), !en
}

func Handle(req Request, db DB) Response {
	switch req.Method {
	case "GET":
		filter := map[string]any{"active": true}
		if req.Query["all"] == "1" {
			u, _ := db.User()
			if u == nil {
				return msg(401, "Oturum açmanız gerekiyor.")
			}
			if str(u["role"]) != "yonetici" {
				return msg(403, "Bu işlem için yetkiniz yok.")
			}
			filter = map[string]any{}
		}
		rows, err := db.ListBy("products", filter, "price_monthly", 200, 0)
		if err != nil {
			return msg(500, "Paketler yüklenemedi.")
		}
		if rows == nil {
			rows = []map[string]any{}
		}
		srvs, _ := db.List("servers", map[string]any{"active": true}, 500, 0)
		used, _ := db.List("services", map[string]any{"status": []any{"beklemede", "aktif", "askida"}}, 1000, 0)
		tally := map[string]float64{}
		for _, s := range used {
			tally[fmt.Sprint(s["server_id"])]++
		}
		freeBy, totBy := map[string]float64{}, map[string]float64{}
		for _, s := range srvs {
			pn := str(s["panel"])
			m := num(s["max_accounts"])
			fr := m - tally[fmt.Sprint(s["id"])]
			if fr < 0 {
				fr = 0
			}
			freeBy[pn] += fr
			totBy[pn] += m
		}
		closed := map[string]bool{}
		for _, r := range rows {
			pn := str(r["panel"])
			if _, seen := closed[pn]; !seen {
				_, off := moduleOff(db, pn)
				closed[pn] = off
			}
			r["sale_closed"] = closed[pn]
			if totBy[pn] > 0 {
				r["capacity_total"] = totBy[pn]
				r["capacity_used"] = totBy[pn] - freeBy[pn]
				r["full"] = freeBy[pn] <= 0
			}
		}
		return Response{Status: 200, Body: map[string]any{"products": rows}}
	case "POST", "PUT", "DELETE":
		u, _ := db.User()
		if u == nil {
			return msg(401, "Oturum açmanız gerekiyor.")
		}
		if str(u["role"]) != "yonetici" {
			return msg(403, "Bu işlem için yetkiniz yok.")
		}
		var id int64
		if req.Method != "POST" {
			id, _ = strconv.ParseInt(req.Query["id"], 10, 64)
			if id <= 0 {
				return msg(400, "Paket numarası eksik.")
			}
			row, _ := db.Get("products", id)
			if row == nil {
				return msg(404, "Paket bulunamadı.")
			}
		}
		if req.Method == "DELETE" {
			if _, err := db.Update("products", id, map[string]any{"active": false}); err != nil {
				return msg(500, "Paket kaldırılamadı.")
			}
			return Response{Status: 200, Body: map[string]any{"ok": true}}
		}
		b, _ := req.Body.(map[string]any)
		data, e := productData(b)
		if e != "" {
			return msg(400, e)
		}
		if nm, off := moduleOff(db, str(data["panel"])); off {
			if req.Method == "POST" {
				return msg(400, nm+" modülü kapalı; bu türde yeni paket eklenemez.")
			}
			old, _ := db.Get("products", id)
			if old != nil && str(old["panel"]) != str(data["panel"]) {
				return msg(400, nm+" modülü kapalı; paket bu türe taşınamaz.")
			}
		}
		if req.Method == "POST" {
			row, err := db.Insert("products", data)
			if err != nil {
				return msg(500, "Paket eklenemedi.")
			}
			return Response{Status: 201, Body: map[string]any{"product": row}}
		}
		row, err := db.Update("products", id, data)
		if err != nil {
			return msg(500, "Paket güncellenemedi.")
		}
		return Response{Status: 200, Body: map[string]any{"product": row}}
	}
	return msg(405, "Bu yöntem desteklenmiyor.")
}
