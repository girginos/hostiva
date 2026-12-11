package main

import (
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

var allowedPanels = map[string]bool{"cpanel": true, "plesk": true, "directadmin": true}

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

func moduleOff(db DB, kind string) (string, bool) {
	rows, _ := db.List("modules", map[string]any{"kind": kind}, 1, 0)
	if len(rows) == 0 {
		return kind, false
	}
	en, _ := rows[0]["enabled"].(bool)
	return str(rows[0]["name"]), !en
}

func Handle(req Request, db DB) Response {
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	if str(u["role"]) != "yonetici" {
		return msg(403, "Bu işlem için yetkiniz yok.")
	}
	live := []any{"beklemede", "aktif", "askida"}
	id, _ := strconv.ParseInt(req.Query["id"], 10, 64)
	switch req.Method {
	case "GET":
		rows, err := db.ListBy("servers", map[string]any{}, "name", 500, 0)
		if err != nil {
			return msg(500, "Sunucular yüklenemedi.")
		}
		used, _ := db.List("services", map[string]any{"status": live}, 1000, 0)
		tally := map[string]int{}
		for _, s := range used {
			tally[fmt.Sprint(s["server_id"])]++
		}
		for _, s := range rows {
			s["accounts"] = tally[fmt.Sprint(s["id"])]
		}
		if rows == nil {
			rows = []map[string]any{}
		}
		return Response{Status: 200, Body: map[string]any{"servers": rows}}
	case "POST", "PUT":
		if req.Method == "PUT" {
			if id <= 0 {
				return msg(400, "Sunucu numarası eksik.")
			}
			if row, _ := db.Get("servers", id); row == nil {
				return msg(404, "Sunucu bulunamadı.")
			}
		}
		b, _ := req.Body.(map[string]any)
		name, host, ip, panel := str(b["name"]), strings.ToLower(str(b["hostname"])), str(b["ip"]), str(b["panel"])
		maxA := int64(num(b["max_accounts"]))
		if len([]rune(name)) < 2 {
			return msg(400, "Sunucu adı en az 2 karakter olmalı.")
		}
		if host == "" || strings.ContainsAny(host, " /:") || !strings.Contains(host, ".") {
			return msg(400, "Geçerli bir sunucu adresi yazın (örn. srv1.ornek.com).")
		}
		if _, err := url.Parse("https://" + host); err != nil {
			return msg(400, "Geçerli bir sunucu adresi yazın.")
		}
		if !allowedPanels[panel] {
			return msg(400, "Geçerli bir kontrol paneli seçin.")
		}
		if nm, off := moduleOff(db, panel); off {
			if req.Method == "POST" {
				return msg(400, nm+" modülü kapalı; bu türde yeni sunucu eklenemez.")
			}
			if old, _ := db.Get("servers", id); old != nil && str(old["panel"]) != panel {
				return msg(400, nm+" modülü kapalı; sunucu bu türe taşınamaz.")
			}
		}
		if maxA < 1 {
			return msg(400, "En çok hesap sayısı en az 1 olmalı.")
		}
		active, ok := b["active"].(bool)
		if !ok {
			active = true
		}
		data := map[string]any{"name": name, "hostname": host, "ip": ip, "panel": panel, "max_accounts": maxA, "active": active}
		for _, col := range []string{"ns1", "ns2", "mail_host"} {
			v := strings.ToLower(str(b[col]))
			if v != "" && (strings.ContainsAny(v, " /:") || !strings.Contains(v, ".")) {
				return msg(400, "Geçerli bir ad sunucusu veya posta adresi yazın (örn. ns1.ornek.com).")
			}
			data[col] = v
		}
		lu := str(b["login_url"])
		if lu != "" && !strings.HasPrefix(lu, "https://") && !strings.HasPrefix(lu, "http://") {
			return msg(400, "Panel giriş adresi http:// veya https:// ile başlamalı.")
		}
		data["login_url"] = lu
		var newPid int64
		if pid := int64(num(b["panel_id"])); pid > 0 {
			newPid = pid
			found := false
			plist, perr := db.Panels()
			if perr != nil {
				return msg(400, "Panel bağlantıları okunamadı.")
			}
			for _, p := range plist {
				if int64(num(p["id"])) != pid {
					continue
				}
				found = true
				if str(p["kind"]) != panel {
					return msg(400, "Seçilen panel bağlantısı bu sunucunun panel türüyle uyumlu değil.")
				}
			}
			if !found {
				return msg(400, "Seçilen panel bağlantısı bulunamadı.")
			}
			data["panel_id"] = pid
		} else {
			data["panel_id"] = nil
		}
		if req.Method == "PUT" {
			old, _ := db.Get("servers", id)
			if old != nil && (str(old["panel"]) != panel || int64(num(old["panel_id"])) != newPid) {
				if n, _ := db.Count("services", map[string]any{"server_id": id, "status": live}); n > 0 {
					return msg(409, "Bu sunucuda açık hizmetler var; panel türü veya bağlantısı değiştirilemez. Önce hizmetleri taşıyın veya feshedin.")
				}
			}
		}
		if req.Method == "POST" {
			row, err := db.Insert("servers", data)
			if err != nil {
				return msg(500, "Sunucu eklenemedi.")
			}
			return Response{Status: 201, Body: map[string]any{"server": row}}
		}
		row, err := db.Update("servers", id, data)
		if err != nil {
			return msg(500, "Sunucu güncellenemedi.")
		}
		return Response{Status: 200, Body: map[string]any{"server": row}}
	case "DELETE":
		if id <= 0 {
			return msg(400, "Sunucu numarası eksik.")
		}
		c, _ := db.Count("services", map[string]any{"server_id": id, "status": live})
		if c > 0 {
			return msg(409, "Bu sunucuda açık hizmetler var; önce taşıyın veya feshedin.")
		}
		ok, err := db.Remove("servers", id)
		if err != nil || !ok {
			return msg(404, "Sunucu bulunamadı.")
		}
		return Response{Status: 200, Body: map[string]any{"ok": true}}
	}
	return msg(405, "Bu yöntem desteklenmiyor.")
}
