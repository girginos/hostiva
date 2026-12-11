package main

import (
	"fmt"
	"strconv"
	"strings"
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
	switch req.Method {
	case "GET":
		users, err := db.Users()
		if err != nil {
			return msg(500, "Hesaplar yüklenemedi.")
		}
		if req.Query["id"] != "" {
			uid, _ := strconv.ParseInt(req.Query["id"], 10, 64)
			var cl map[string]any
			for _, x := range users {
				if fmt.Sprint(x["id"]) == fmt.Sprint(uid) {
					cl = x
				}
			}
			if cl == nil || uid <= 0 {
				return msg(404, "Müşteri bulunamadı.")
			}
			f := map[string]any{"user_id": uid}
			svcs, _ := db.ListBy("services", f, "-id", 200, 0)
			invs, _ := db.ListBy("invoices", f, "-id", 200, 0)
			ords, _ := db.ListBy("orders", f, "-id", 200, 0)
			tks, _ := db.ListBy("tickets", f, "-id", 200, 0)
			notes, _ := db.ListBy("client_notes", f, "-id", 200, 0)
			prods, _ := db.List("products", map[string]any{}, 1000, 0)
			pn := map[string]string{}
			for _, p := range prods {
				pn[fmt.Sprint(p["id"])] = str(p["name"])
			}
			dom := map[string]string{}
			for _, s := range svcs {
				s["product_name"] = pn[fmt.Sprint(s["product_id"])]
				dom[fmt.Sprint(s["id"])] = str(s["domain"])
			}
			debt := 0.0
			for _, i := range invs {
				i["domain"] = dom[fmt.Sprint(i["service_id"])]
				if str(i["status"]) == "odenmedi" {
					debt += num(i["amount"])
				}
			}
			for _, o := range ords {
				o["product_name"] = pn[fmt.Sprint(o["product_id"])]
			}
			return Response{Status: 200, Body: map[string]any{"client": map[string]any{"id": cl["id"], "login": cl["login"], "name": cl["name"], "role": cl["role"], "unpaid": debt}, "services": svcs, "invoices": invs, "orders": ords, "tickets": tks, "notes": notes}}
		}
		svcs, _ := db.List("services", map[string]any{"status": []any{"beklemede", "aktif", "askida"}}, 1000, 0)
		invs, _ := db.List("invoices", map[string]any{"status": "odenmedi"}, 1000, 0)
		sc, debt := map[string]int{}, map[string]float64{}
		for _, s := range svcs {
			sc[fmt.Sprint(s["user_id"])]++
		}
		for _, i := range invs {
			debt[fmt.Sprint(i["user_id"])] += num(i["amount"])
		}
		out := []map[string]any{}
		for _, x := range users {
			k := fmt.Sprint(x["id"])
			out = append(out, map[string]any{"id": x["id"], "login": x["login"], "name": x["name"], "role": x["role"], "services": sc[k], "unpaid": debt[k]})
		}
		return Response{Status: 200, Body: map[string]any{"clients": out}}
	case "POST":
		b, _ := req.Body.(map[string]any)
		if str(b["action"]) == "note" {
			uid := int64(num(b["user_id"]))
			text := []rune(str(b["body"]))
			if uid <= 0 || len(text) < 2 {
				return msg(400, "Not en az 2 karakter olmalı.")
			}
			if len(text) > 2000 {
				text = text[:2000]
			}
			row, err := db.Insert("client_notes", map[string]any{"user_id": uid, "author": str(u["name"]), "body": string(text)})
			if err != nil {
				return msg(500, "Not kaydedilemedi.")
			}
			return Response{Status: 201, Body: map[string]any{"note": row}}
		}
		login := strings.ToLower(str(b["login"]))
		pw, _ := b["password"].(string)
		name, role := str(b["name"]), str(b["role"])
		if role != "uye" && role != "yonetici" {
			role = "uye"
		}
		if len(login) < 3 || len([]rune(name)) < 2 {
			return msg(400, "Ad ve en az 3 karakterli kullanıcı adı girin.")
		}
		if len([]rune(pw)) < 8 {
			return msg(400, "Parola en az 8 karakter olmalı.")
		}
		row, err := db.AddUser(login, pw, name, role)
		if err != nil {
			return msg(400, err.Error())
		}
		return Response{Status: 201, Body: map[string]any{"user": row}}
	case "DELETE":
		if req.Query["note"] != "" {
			nid, _ := strconv.ParseInt(req.Query["note"], 10, 64)
			ok, _ := db.Remove("client_notes", nid)
			if !ok {
				return msg(404, "Not bulunamadı.")
			}
			return Response{Status: 200, Body: map[string]any{"ok": true}}
		}
		id, _ := strconv.ParseInt(req.Query["id"], 10, 64)
		if id <= 0 {
			return msg(400, "Hesap numarası eksik.")
		}
		if fmt.Sprint(id) == fmt.Sprint(u["id"]) {
			return msg(400, "Kendi hesabınızı silemezsiniz.")
		}
		c, _ := db.Count("services", map[string]any{"user_id": id, "status": []any{"beklemede", "aktif", "askida"}})
		if c > 0 {
			return msg(409, "Bu müşterinin açık hizmetleri var; önce feshedin.")
		}
		ok, err := db.RemoveUser(id)
		if err != nil || !ok {
			return msg(404, "Hesap bulunamadı.")
		}
		return Response{Status: 200, Body: map[string]any{"ok": true}}
	}
	return msg(405, "Bu yöntem desteklenmiyor.")
}
