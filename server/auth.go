package main

import (
	"fmt"
	"strings"
	"time"
)

func str(v any) string { s, _ := v.(string); return strings.TrimSpace(s) }

func bad(m string) Response { return Response{Status: 400, Body: map[string]any{"error": m}} }

func Handle(req Request, db DB) Response {
	if req.Method == "GET" {
		u, _ := db.User()
		if u == nil {
			return Response{Status: 401, Body: map[string]any{"error": "Oturum açmanız gerekiyor."}}
		}
		return Response{Status: 200, Body: map[string]any{"user": u}}
	}
	if req.Method != "POST" {
		return Response{Status: 405, Body: map[string]any{"error": "Bu yöntem desteklenmiyor."}}
	}
	b, _ := req.Body.(map[string]any)
	switch str(b["action"]) {
	case "login":
		login := str(b["login"])
		pw, _ := b["password"].(string)
		if login == "" || pw == "" {
			return bad("Kullanıcı adı ve parola gerekli.")
		}
		r, err := db.Login(login, pw)
		if err != nil {
			return bad(err.Error())
		}
		if r == nil {
			return bad("Kullanıcı adı veya parola hatalı.")
		}
		return Response{Status: 200, Body: r}
	case "register":
		login := strings.ToLower(str(b["login"]))
		pw, _ := b["password"].(string)
		name := str(b["name"])
		if len(login) < 3 {
			return bad("Kullanıcı adı en az 3 karakter olmalı.")
		}
		if len([]rune(name)) < 2 {
			return bad("Ad soyad veya firma adı girin.")
		}
		if len([]rune(pw)) < 8 {
			return bad("Parola en az 8 karakter olmalı.")
		}
		if _, err := db.Register(login, pw, name); err != nil {
			return bad(err.Error())
		}
		r, err := db.Login(login, pw)
		if err != nil || r == nil {
			return bad("Hesap oluşturuldu, lütfen giriş yapın.")
		}
		return Response{Status: 201, Body: r}
	case "forgot":
		login := strings.ToLower(str(b["login"]))
		email := strings.ToLower(str(b["email"]))
		if login == "" || len(login) > 60 || !strings.Contains(email, "@") || len(email) > 120 {
			return bad("Kullanıcı adınızı ve kayıtlı e-posta adresinizi girin.")
		}
		neutral := Response{Status: 200, Body: map[string]any{"ok": true, "message": "Bilgileriniz kayıtlarımızla eşleşiyorsa şifre sıfırlama talebiniz destek ekibine iletildi. Ekibimiz sizinle iletişime geçecek."}}
		uid := ""
		name := login
		verified := false
		if users, err := db.Users(); err == nil && len(users) > 0 {
			for _, x := range users {
				if strings.EqualFold(str(x["login"]), login) {
					if str(x["role"]) != "uye" {
						return neutral
					}
					uid = fmt.Sprint(x["id"])
					if n := str(x["name"]); n != "" {
						name = n
					}
					verified = true
				}
			}
			if !verified {
				return neutral
			}
		}
		rows, _ := db.List("orders", map[string]any{"contact_email": map[string]any{"like": email}}, 50, 0)
		var match map[string]any
		for _, o := range rows {
			if !strings.EqualFold(str(o["contact_email"]), email) {
				continue
			}
			if verified && fmt.Sprint(o["user_id"]) != uid {
				continue
			}
			match = o
			break
		}
		if match == nil {
			return neutral
		}
		userID := match["user_id"]
		subject := "Şifre sıfırlama talebi"
		if ex, _ := db.List("tickets", map[string]any{"user_id": userID, "subject": subject, "status": []any{"acik", "yanitlandi"}}, 1, 0); len(ex) > 0 {
			return neutral
		}
		t, err := db.Insert("tickets", map[string]any{"user_id": userID, "user_name": name, "subject": subject, "department": "teknik", "priority": "orta", "status": "acik", "updated_at": time.Now().Format(time.RFC3339)})
		if err != nil || t == nil {
			return neutral
		}
		_, _ = db.Insert("ticket_replies", map[string]any{"ticket_id": t["id"], "user_id": userID, "author": name, "is_staff": false, "message": "Giriş ekranından şifre sıfırlama istendi.\nKullanıcı adı: " + login + "\nE-posta: " + email + "\nE-posta, hesabın bir siparişindeki iletişim adresiyle eşleşti."})
		return neutral
	case "logout":
		_ = db.Logout()
		return Response{Status: 200, Body: map[string]any{"ok": true}}
	case "password":
		u, _ := db.User()
		if u == nil {
			return Response{Status: 401, Body: map[string]any{"error": "Oturum açmanız gerekiyor."}}
		}
		oldPw, _ := b["old"].(string)
		newPw, _ := b["new"].(string)
		if len([]rune(newPw)) < 8 {
			return bad("Yeni parola en az 8 karakter olmalı.")
		}
		ok, err := db.ChangePassword(oldPw, newPw)
		if err != nil {
			return bad(err.Error())
		}
		if !ok {
			return bad("Mevcut parola hatalı.")
		}
		return Response{Status: 200, Body: map[string]any{"ok": true}}
	}
	return bad("Geçersiz işlem.")
}
