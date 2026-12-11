package main

import (
	"strconv"
	"strings"
)

func msg(s int, m string) Response { return Response{Status: s, Body: map[string]any{"error": m}} }

func clean(p map[string]any) map[string]any {
	delete(p, "secret")
	return p
}

func moduleOff(db DB, kind string) (string, bool) {
	rows, _ := db.List("modules", map[string]any{"kind": kind}, 1, 0)
	if len(rows) == 0 {
		return kind, false
	}
	en, _ := rows[0]["enabled"].(bool)
	nm, _ := rows[0]["name"].(string)
	return nm, !en
}

func Handle(req Request, db DB) Response {
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	if r, _ := u["role"].(string); r != "yonetici" {
		return msg(403, "Bu işlem için yetkiniz yok.")
	}
	id, _ := strconv.ParseInt(req.Query["id"], 10, 64)
	switch req.Method {
	case "GET":
		if req.Query["log"] == "1" {
			logs, err := db.PanelLog(50)
			if err != nil {
				return msg(400, "Günlük okunamadı: "+err.Error())
			}
			return Response{Status: 200, Body: map[string]any{"log": logs}}
		}
		if req.Query["packages"] == "1" {
			if id == 0 {
				return msg(400, "Panel seçilmedi.")
			}
			r, err := db.PanelAccount(id, "packages", map[string]any{})
			if err != nil {
				return msg(400, "Paketler alınamadı: "+err.Error())
			}
			return Response{Status: 200, Body: map[string]any{"result": r}}
		}
		list, err := db.Panels()
		if err != nil {
			return msg(400, "Paneller okunamadı: "+err.Error())
		}
		for _, p := range list {
			clean(p)
		}
		return Response{Status: 200, Body: map[string]any{"panels": list}}
	case "POST":
		if req.Query["test"] == "1" {
			if id == 0 {
				return msg(400, "Panel seçilmedi.")
			}
			r, err := db.TestPanel(id)
			if err != nil {
				return Response{Status: 200, Body: map[string]any{"ok": false, "message": err.Error()}}
			}
			return Response{Status: 200, Body: map[string]any{"result": r}}
		}
		b, _ := req.Body.(map[string]any)
		if b == nil {
			return msg(400, "Eksik bilgi.")
		}
		name, _ := b["name"].(string)
		kind, _ := b["kind"].(string)
		addr, _ := b["address"].(string)
		user, _ := b["username"].(string)
		secret, _ := b["secret"].(string)
		insecure, _ := b["insecure"].(bool)
		name, addr, user = strings.TrimSpace(name), strings.TrimSpace(addr), strings.TrimSpace(user)
		if name == "" || addr == "" {
			return msg(400, "Ad ve adres zorunludur.")
		}
		// Adresten yalnız sunucu adını ve portu ayır: "https://sunucu.ornek.com:8443/" -> host + port
		h := strings.TrimPrefix(strings.TrimPrefix(addr, "https://"), "http://")
		if i := strings.IndexAny(h, "/?#"); i >= 0 {
			h = h[:i]
		}
		if i := strings.LastIndex(h, "@"); i >= 0 {
			h = h[i+1:]
		}
		port := 0
		if i := strings.LastIndex(h, ":"); i >= 0 {
			if p, err := strconv.Atoi(h[i+1:]); err == nil && p > 0 && p < 65536 {
				port = p
				h = h[:i]
			} else {
				return msg(400, "Adresteki port numarası geçersiz.")
			}
		}
		h = strings.Trim(strings.TrimSpace(h), ".")
		if h == "" || strings.ContainsAny(h, " \t") {
			return msg(400, "Adreste geçerli bir sunucu adı veya IP adresi bulunamadı.")
		}
		if port == 0 {
			switch kind {
			case "cpanel":
				port = 2087
			case "plesk":
				port = 8443
			case "directadmin":
				port = 2222
			}
		}
		addr = "https://" + h + ":" + strconv.Itoa(port)
		if len([]rune(name)) > 80 || len(addr) > 300 {
			return msg(400, "Ad veya adres çok uzun.")
		}
		if kind != "cpanel" && kind != "plesk" && kind != "directadmin" {
			return msg(400, "Geçersiz panel türü.")
		}
		if nm, off := moduleOff(db, kind); off {
			return msg(400, nm+" modülü kapalı; bu türde panel bağlantısı eklenemez veya düzenlenemez.")
		}
		m := map[string]any{"name": name, "kind": kind, "host": h, "port": port, "username": user, "insecure": insecure}
		if id > 0 {
			m["id"] = id
		}
		if secret != "" {
			m["secret"] = secret
		} else if id == 0 {
			return msg(400, "API anahtarı zorunludur.")
		}
		r, err := db.SavePanel(m)
		if err != nil {
			e := err.Error()
			if strings.Contains(strings.ToLower(e), "did not accept the login") {
				hint := "API anahtarını kontrol edin."
				switch kind {
				case "plesk":
					hint = "Bu alana yönetici parolası değil, Plesk API anahtarı (secret key) yazılmalı; anahtarı IP kısıtlamasız oluşturun."
				case "cpanel":
					hint = "Bu alana root parolası değil, WHM'de oluşturulan API token yazılmalı."
				case "directadmin":
					hint = "Bu alana parola değil, DirectAdmin login key yazılmalı."
				}
				return msg(400, "Sunucuya ulaşıldı ama panel girişi kabul etmedi. "+hint)
			}
			return msg(400, e)
		}
		return Response{Status: 200, Body: map[string]any{"panel": clean(r)}}
	case "DELETE":
		if id == 0 {
			return msg(400, "Panel seçilmedi.")
		}
		if n, _ := db.Count("servers", map[string]any{"panel_id": id, "active": true}); n > 0 {
			return msg(409, "Bu panel bağlantısı etkin sunucularda kullanılıyor; önce sunucudaki bağlantıyı değiştirin.")
		}
		if _, err := db.RemovePanel(id); err != nil {
			return msg(400, err.Error())
		}
		return Response{Status: 200, Body: map[string]any{"ok": true}}
	}
	return msg(405, "Desteklenmeyen yöntem.")
}
