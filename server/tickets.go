package main

import (
	"fmt"
	"strconv"
	"strings"
	"time"
)

var depts = map[string]bool{"teknik": true, "fatura": true, "satis": true}
var prios = map[string]bool{"dusuk": true, "orta": true, "yuksek": true}

func str(v any) string { s, _ := v.(string); return strings.TrimSpace(s) }

func msg(s int, m string) Response { return Response{Status: s, Body: map[string]any{"error": m}} }

func Handle(req Request, db DB) Response {
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	admin := str(u["role"]) == "yonetici"
	name := str(u["name"])
	if name == "" {
		name = str(u["login"])
	}
	now := time.Now().Format(time.RFC3339)
	id, _ := strconv.ParseInt(req.Query["id"], 10, 64)

	getOwned := func() (map[string]any, *Response) {
		if id <= 0 {
			r := msg(400, "Talep numarası eksik.")
			return nil, &r
		}
		t, _ := db.Get("tickets", id)
		if t == nil || (!admin && fmt.Sprint(t["user_id"]) != fmt.Sprint(u["id"])) {
			r := msg(404, "Talep bulunamadı.")
			return nil, &r
		}
		return t, nil
	}

	switch req.Method {
	case "GET":
		if req.Query["id"] != "" {
			t, r := getOwned()
			if r != nil {
				return *r
			}
			replies, _ := db.ListBy("ticket_replies", map[string]any{"ticket_id": id}, "id", 500, 0)
			if replies == nil {
				replies = []map[string]any{}
			}
			return Response{Status: 200, Body: map[string]any{"ticket": t, "replies": replies}}
		}
		filter := map[string]any{}
		if !admin {
			filter["user_id"] = u["id"]
		}
		if s := req.Query["status"]; s == "acik" || s == "yanitlandi" || s == "kapali" {
			filter["status"] = s
		}
		rows, err := db.ListBy("tickets", filter, "-updated_at", 500, 0)
		if err != nil {
			return msg(500, "Talepler yüklenemedi.")
		}
		if rows == nil {
			rows = []map[string]any{}
		}
		return Response{Status: 200, Body: map[string]any{"tickets": rows}}
	case "POST":
		b, _ := req.Body.(map[string]any)
		if sid, _ := strconv.ParseInt(fmt.Sprint(b["change_service_id"]), 10, 64); sid > 0 || b["change_service_id"] != nil {
			if admin {
				return msg(403, "Paket değişikliği talebini müşteri açar.")
			}
			svc, _ := db.Get("services", sid)
			if svc == nil || fmt.Sprint(svc["user_id"]) != fmt.Sprint(u["id"]) {
				return msg(404, "Hizmet bulunamadı.")
			}
			if st := str(svc["status"]); st != "aktif" && st != "askida" {
				return msg(400, "Paket değişikliği yalnız aktif veya askıdaki hizmetler için istenir.")
			}
			tid, _ := strconv.ParseInt(fmt.Sprint(b["change_product_id"]), 10, 64)
			np, _ := db.Get("products", tid)
			cp, _ := db.Get("products", svc["product_id"])
			if np == nil || cp == nil {
				return msg(404, "Hedef paket bulunamadı.")
			}
			if act, _ := np["active"].(bool); !act {
				return msg(400, "Hedef paket satışa açık değil.")
			}
			if str(np["panel"]) != str(cp["panel"]) {
				return msg(400, "Yalnız aynı panel türündeki paketlere geçilebilir.")
			}
			if fmt.Sprint(np["id"]) == fmt.Sprint(svc["product_id"]) {
				return msg(400, "Hizmetiniz zaten bu pakette.")
			}
			price := 0.0
			switch v := np["price_monthly"].(type) {
			case float64:
				price = v
			}
			if str(svc["cycle"]) == "yillik" {
				price, _ = np["price_yearly"].(float64)
			}
			domain := str(svc["domain"])
			subject := "Paket değişikliği: " + domain
			if ex, _ := db.List("tickets", map[string]any{"user_id": u["id"], "subject": subject, "status": []any{"acik", "yanitlandi"}}, 1, 0); len(ex) > 0 {
				return msg(409, "Bu hizmet için açık bir paket değişikliği talebiniz zaten var.")
			}
			cyc := "aylık"
			if str(svc["cycle"]) == "yillik" {
				cyc = "yıllık"
			}
			msgTxt := fmt.Sprintf("Hizmet: %s\nMevcut paket: %s\nTalep edilen paket: %s\nÖdeme döngüsü: %s\nYeni tutar (sunucuda hesaplanan): %.2f TL", domain, str(cp["name"]), str(np["name"]), cyc, price)
			if note := str(b["message"]); note != "" {
				if len([]rune(note)) > 500 {
					return msg(400, "Not en fazla 500 karakter olabilir.")
				}
				msgTxt += "\nMüşteri notu: " + note
			}
			t, err := db.Insert("tickets", map[string]any{"user_id": u["id"], "user_name": name, "subject": subject, "department": "satis", "priority": "orta", "status": "acik", "updated_at": now})
			if err != nil {
				return msg(500, "Talep açılamadı.")
			}
			_, _ = db.Insert("ticket_replies", map[string]any{"ticket_id": t["id"], "user_id": u["id"], "author": name, "is_staff": false, "message": msgTxt})
			return Response{Status: 201, Body: map[string]any{"ticket": t}}
		}
		subject, message := str(b["subject"]), str(b["message"])
		dept, prio := str(b["department"]), str(b["priority"])
		if len([]rune(subject)) < 4 || len([]rune(subject)) > 150 {
			return msg(400, "Konu 4-150 karakter olmalı.")
		}
		if len([]rune(message)) < 10 {
			return msg(400, "Mesaj en az 10 karakter olmalı.")
		}
		if !depts[dept] || !prios[prio] {
			return msg(400, "Bölüm ve öncelik seçin.")
		}
		t, err := db.Insert("tickets", map[string]any{"user_id": u["id"], "user_name": name, "subject": subject, "department": dept, "priority": prio, "status": "acik", "updated_at": now})
		if err != nil {
			return msg(500, "Talep açılamadı.")
		}
		_, _ = db.Insert("ticket_replies", map[string]any{"ticket_id": t["id"], "user_id": u["id"], "author": name, "is_staff": admin, "message": message})
		return Response{Status: 201, Body: map[string]any{"ticket": t}}
	case "PUT":
		t, r := getOwned()
		if r != nil {
			return *r
		}
		b, _ := req.Body.(map[string]any)
		switch str(b["action"]) {
		case "reply":
			m := str(b["message"])
			if len([]rune(m)) < 2 {
				return msg(400, "Yanıt boş olamaz.")
			}
			if _, err := db.Insert("ticket_replies", map[string]any{"ticket_id": t["id"], "user_id": u["id"], "author": name, "is_staff": admin, "message": m}); err != nil {
				return msg(500, "Yanıt kaydedilemedi.")
			}
			st := "acik"
			if admin {
				st = "yanitlandi"
			}
			_, _ = db.Update("tickets", id, map[string]any{"status": st, "updated_at": now})
			return Response{Status: 200, Body: map[string]any{"ok": true}}
		case "close":
			_, _ = db.Update("tickets", id, map[string]any{"status": "kapali", "updated_at": now})
			return Response{Status: 200, Body: map[string]any{"ok": true}}
		}
		return msg(400, "Geçersiz işlem.")
	}
	return msg(405, "Bu yöntem desteklenmiyor.")
}
