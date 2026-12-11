package main

import (
	"encoding/json"
	"strconv"
	"strings"
)

func str(v any) string { s, _ := v.(string); return strings.TrimSpace(s) }

func msg(s int, m string) Response { return Response{Status: s, Body: map[string]any{"error": m}} }

func parseSettings(raw string) map[string]string {
	out := map[string]string{}
	_ = json.Unmarshal([]byte(raw), &out)
	return out
}

// GET herkese açık: yalnız tür, ad ve açık/kapalı bilgisi. GET ?all=1 yönetici: ayarlarla birlikte.
// PUT ?id= yönetici: açma-kapama ve ayar güncelleme.
func Handle(req Request, db DB) Response {
	switch req.Method {
	case "GET":
		admin := false
		if req.Query["all"] == "1" {
			u, _ := db.User()
			if u == nil {
				return msg(401, "Oturum açmanız gerekiyor.")
			}
			if str(u["role"]) != "yonetici" {
				return msg(403, "Bu işlem için yetkiniz yok.")
			}
			admin = true
		}
		rows, err := db.ListBy("modules", map[string]any{}, "id", 50, 0)
		if err != nil {
			return msg(500, "Modüller yüklenemedi.")
		}
		out := []map[string]any{}
		for _, r := range rows {
			en, _ := r["enabled"].(bool)
			m := map[string]any{"id": r["id"], "kind": r["kind"], "name": r["name"], "enabled": en}
			if admin {
				m["description"] = r["description"]
				m["settings"] = parseSettings(str(r["settings"]))
				m["updated_at"] = r["updated_at"]
				n, _ := db.Count("products", map[string]any{"panel": r["kind"], "active": true})
				m["products"] = n
				sv, _ := db.Count("servers", map[string]any{"panel": r["kind"], "active": true})
				m["servers"] = sv
				live, _ := db.List("services", map[string]any{"status": []any{"beklemede", "aktif", "askida"}}, 1000, 0)
				pids := []any{}
				for _, s := range live {
					pids = append(pids, s["product_id"])
				}
				cnt := 0
				if len(pids) > 0 {
					ps, _ := db.List("products", map[string]any{"id": pids, "panel": r["kind"]}, 1000, 0)
					ok := map[string]bool{}
					for _, p := range ps {
						ok[strconv.FormatInt(int64(num(p["id"])), 10)] = true
					}
					for _, s := range live {
						if ok[strconv.FormatInt(int64(num(s["product_id"])), 10)] {
							cnt++
						}
					}
				}
				m["services"] = cnt
			}
			out = append(out, m)
		}
		return Response{Status: 200, Body: map[string]any{"modules": out}}
	case "PUT":
		u, _ := db.User()
		if u == nil {
			return msg(401, "Oturum açmanız gerekiyor.")
		}
		if str(u["role"]) != "yonetici" {
			return msg(403, "Bu işlem için yetkiniz yok.")
		}
		id, _ := strconv.ParseInt(req.Query["id"], 10, 64)
		if id <= 0 {
			return msg(400, "Modül numarası eksik.")
		}
		row, _ := db.Get("modules", id)
		if row == nil {
			return msg(404, "Modül bulunamadı.")
		}
		b, _ := req.Body.(map[string]any)
		if b == nil {
			return msg(400, "Eksik bilgi.")
		}
		upd := map[string]any{"updated_at": "now()"}
		delete(upd, "updated_at")
		what := ""
		kind := str(row["kind"])
		if en, ok := b["enabled"].(bool); ok {
			upd["enabled"] = en
			if en {
				what = "açıldı"
			} else {
				what = "kapatıldı"
			}
		}
		if s, ok := b["settings"].(map[string]any); ok {
			port := str(s["port"])
			if port != "" {
				p, err := strconv.Atoi(port)
				if err != nil || p < 1 || p > 65535 {
					return msg(400, "Port numarası 1 ile 65535 arasında olmalı.")
				}
			}
			login := "false"
			if lv, _ := s["login"].(bool); lv || str(s["login"]) == "true" {
				login = "true"
			}
			if kind == "directadmin" && login == "true" {
				return msg(400, "DirectAdmin tek tıkla girişi desteklemez.")
			}
			if what == "" {
				what = "ayarları güncellendi"
			}
			raw, _ := json.Marshal(map[string]string{"port": port, "login": login})
			upd["settings"] = string(raw)
		}
		if len(upd) == 0 {
			return msg(400, "Değiştirilecek bir şey yok.")
		}
		nr, err := db.Update("modules", id, upd)
		if err != nil {
			return msg(500, "Modül güncellenemedi.")
		}
		_, _ = db.Insert("module_logs", map[string]any{"service_id": 0, "action": "module", "panel": kind, "call": "modül", "result": "Başarılı: " + str(row["name"]) + " modülü " + what + " (" + str(u["login"]) + ")"})
		return Response{Status: 200, Body: map[string]any{"module": nr}}
	}
	return msg(405, "Bu yöntem desteklenmiyor.")
}

func num(v any) float64 {
	switch t := v.(type) {
	case float64:
		return t
	case int:
		return float64(t)
	case int64:
		return float64(t)
	}
	return 0
}
