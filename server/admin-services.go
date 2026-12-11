package main

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"
)

func toMB(v any, key string) (float64, bool) {
	mul := 1.0
	k := strings.ToLower(key)
	if strings.Contains(k, "gb") {
		mul = 1024
	} else if strings.Contains(k, "kb") {
		mul = 1.0 / 1024
	}
	switch t := v.(type) {
	case float64:
		return t * mul, true
	case int:
		return float64(t) * mul, true
	case int64:
		return float64(t) * mul, true
	case string:
		s := strings.ToLower(strings.TrimSpace(t))
		u := mul
		switch {
		case strings.HasSuffix(s, "tb") || strings.HasSuffix(s, "t"):
			u = 1024 * 1024
		case strings.HasSuffix(s, "gb") || strings.HasSuffix(s, "g"):
			u = 1024
		case strings.HasSuffix(s, "kb") || strings.HasSuffix(s, "k"):
			u = 1.0 / 1024
		case strings.HasSuffix(s, "mb") || strings.HasSuffix(s, "m"):
			u = 1
		}
		s = strings.TrimRight(s, "tgkmb ")
		f, err := strconv.ParseFloat(strings.ReplaceAll(s, ",", "."), 64)
		if err != nil {
			return 0, false
		}
		return f * u, true
	}
	return 0, false
}

func findUsage(m map[string]any, names []string, depth int) (float64, bool) {
	for k, v := range m {
		lk := strings.ToLower(strings.ReplaceAll(k, "-", "_"))
		for _, n := range names {
			if lk == n {
				if f, ok := toMB(v, lk); ok {
					return f, true
				}
			}
		}
	}
	if depth < 3 {
		for _, v := range m {
			switch t := v.(type) {
			case map[string]any:
				if f, ok := findUsage(t, names, depth+1); ok {
					return f, true
				}
			case []any:
				for _, e := range t {
					if mm, ok := e.(map[string]any); ok {
						if f, ok := findUsage(mm, names, depth+1); ok {
							return f, true
						}
					}
				}
			}
		}
	}
	return 0, false
}

func pullUsage(db DB, svc map[string]any) Response {
	if str(svc["username"]) == "" || svc["server_id"] == nil {
		return msg(400, "Hizmetin panel hesabı henüz hazır değil.")
	}
	sv, _ := db.Get("servers", svc["server_id"])
	if sv == nil || sv["panel_id"] == nil {
		return msg(400, "Bu hizmetin sunucusuna bir panel bağlantısı atanmamış.")
	}
	panel := ""
	if p, _ := db.Get("products", svc["product_id"]); p != nil {
		panel = str(p["panel"])
	}
	res, err := db.PanelAccount(int64(num(sv["panel_id"])), "info", map[string]any{"username": str(svc["username"]), "domain": str(svc["domain"])})
	m := ""
	ok := err == nil
	if err != nil {
		m = err.Error()
	} else if res != nil {
		if v, has := res["ok"].(bool); has && !v {
			ok = false
		}
		m = str(res["message"])
	} else {
		ok = false
	}
	var disk, bw float64
	var hd, hb bool
	if ok {
		disk, hd = findUsage(res, []string{"disk_used_mb", "diskused", "disk_used", "disk_usage", "diskusage", "disk_used_gb", "disk"}, 0)
		bw, hb = findUsage(res, []string{"bandwidth_used_mb", "bandwidthused", "bandwidth_used", "bandwidth_usage", "bandwidth", "bw_used", "bandwidth_used_gb", "traffic_used"}, 0)
		if !hd && !hb {
			ok = false
			m = "Panel kullanım bilgisi döndürmedi."
		}
	}
	if !ok {
		if m == "" {
			m = "panel işlemi başarısız"
		}
		_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "usage", "panel": panel, "call": "info", "result": "HATA: " + m})
		return msg(400, "Panel kullanım bilgisini vermedi, kayıtlı değer korundu: "+m)
	}
	upd := map[string]any{"usage_at": time.Now().Format(time.RFC3339)}
	if hd {
		upd["disk_used_mb"] = disk
	}
	if hb {
		upd["bandwidth_used_mb"] = bw
	}
	row, uerr := db.Update("services", svc["id"], upd)
	if uerr != nil {
		return msg(500, "Kullanım okundu ancak kaydedilemedi.")
	}
	_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "usage", "panel": panel, "call": "info", "result": fmt.Sprintf("Başarılı: disk %.0f MB, trafik %.0f MB", disk, bw)})
	return Response{Status: 200, Body: map[string]any{"service": row, "message": fmt.Sprintf("Kullanım güncellendi: disk %.0f MB, trafik %.0f MB.", disk, bw)}}
}

// Panel modülleri: yeni panel eklemek için buraya bir satır eklenir.
type module struct {
	name  string
	calls map[string]string
}

var modules = map[string]module{
	"cpanel":      {"cPanel / WHM", map[string]string{"create": "createacct", "suspend": "suspendacct", "unsuspend": "unsuspendacct", "terminate": "removeacct"}},
	"plesk":       {"Plesk", map[string]string{"create": "webspace add", "suspend": "webspace set status 16", "unsuspend": "webspace set status 0", "terminate": "webspace del"}},
	"directadmin": {"DirectAdmin", map[string]string{"create": "CMD_API_ACCOUNT_USER", "suspend": "CMD_API_SELECT_USERS suspend", "unsuspend": "CMD_API_SELECT_USERS unsuspend", "terminate": "CMD_API_SELECT_USERS delete"}},
}

var transitions = map[string]struct{ from []string; to string }{
	"create":    {[]string{"beklemede"}, "aktif"},
	"suspend":   {[]string{"aktif"}, "askida"},
	"unsuspend": {[]string{"askida"}, "aktif"},
	"terminate": {[]string{"beklemede", "aktif", "askida"}, "feshedildi"},
}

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

func randPass() string {
	const cs = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	out := make([]byte, 16)
	for i := range b {
		out[i] = cs[int(b[i])%len(cs)]
	}
	return string(out) + "#7"
}

func makeUsername(domain string) string {
	var sb strings.Builder
	for _, r := range domain {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') {
			sb.WriteRune(r)
		}
		if sb.Len() >= 6 {
			break
		}
	}
	b := make([]byte, 1)
	_, _ = rand.Read(b)
	return sb.String() + hex.EncodeToString(b)
}

// Panelde hesabı henüz açılmamış (beklemede) hizmetin paketi yalnız kayıtta değişir; panele çağrı gitmez.
func pendingPackage(db DB, svc map[string]any, b map[string]any) Response {
	tid := int64(num(b["product_id"]))
	if tid <= 0 {
		return msg(400, "Hedef paketi seçin.")
	}
	np, _ := db.Get("products", tid)
	if np == nil {
		return msg(404, "Hedef paket bulunamadı.")
	}
	if act, _ := np["active"].(bool); !act {
		return msg(400, "Hedef paket satışa açık değil.")
	}
	if fmt.Sprint(np["id"]) == fmt.Sprint(svc["product_id"]) {
		return msg(400, "Hizmet zaten bu pakette.")
	}
	oldPanel := ""
	if op, _ := db.Get("products", svc["product_id"]); op != nil {
		oldPanel = str(op["panel"])
	}
	if str(np["panel"]) != oldPanel {
		return msg(400, "Hedef paket aynı panel türünde olmalı.")
	}
	price := num(np["price_monthly"])
	if str(svc["cycle"]) == "yillik" {
		price = num(np["price_yearly"])
	}
	if price <= 0 {
		return msg(400, "Hedef paketin fiyatı tanımlı değil.")
	}
	row, err := db.Update("services", svc["id"], map[string]any{"product_id": np["id"], "amount": price})
	if err != nil {
		return msg(500, "Hizmet kaydı güncellenemedi.")
	}
	_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "package", "panel": oldPanel, "call": "kayit-guncelleme", "result": "Başarılı: hesap açılmadan paket " + str(np["name"]) + " olarak değiştirildi"})
	return Response{Status: 200, Body: map[string]any{"service": row, "message": "Paket " + str(np["name"]) + " olarak değiştirildi. Hesap açılırken bu paket kullanılacak."}}
}

// moduleOff: panel türünün modülü kapalıysa adını ve true döner.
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
	switch req.Method {
	case "GET":
		filter := map[string]any{}
		if s := req.Query["status"]; s != "" {
			filter["status"] = s
		}
		oneID, _ := strconv.ParseInt(req.Query["id"], 10, 64)
		if req.Query["id"] != "" {
			if oneID <= 0 {
				return msg(404, "Hizmet bulunamadı.")
			}
			filter["id"] = oneID
		}
		rows, err := db.ListBy("services", filter, "-id", 1000, 0)
		if err != nil {
			return msg(500, "Hizmetler yüklenemedi.")
		}
		pids, sids := []any{}, []any{}
		for _, s := range rows {
			pids = append(pids, s["product_id"])
			if s["server_id"] != nil {
				sids = append(sids, s["server_id"])
			}
		}
		prods, srvs, names := map[string]map[string]any{}, map[string]map[string]any{}, map[string]any{}
		if len(pids) > 0 {
			ps, _ := db.List("products", map[string]any{"id": pids}, 1000, 0)
			for _, p := range ps {
				prods[fmt.Sprint(p["id"])] = p
			}
		}
		if len(sids) > 0 {
			ss, _ := db.List("servers", map[string]any{"id": sids}, 1000, 0)
			for _, s := range ss {
				srvs[fmt.Sprint(s["id"])] = s
			}
		}
		users, _ := db.Users()
		for _, x := range users {
			names[fmt.Sprint(x["id"])] = x["name"]
		}
		canc := map[string]map[string]any{}
		addonsBy := map[string][]map[string]any{}
		if len(rows) > 0 {
			svids := []any{}
			for _, s := range rows {
				svids = append(svids, s["id"])
			}
			ars, _ := db.ListBy("service_addons", map[string]any{"service_id": svids}, "id", 1000, 0)
			for _, a := range ars {
				k := fmt.Sprint(a["service_id"])
				addonsBy[k] = append(addonsBy[k], map[string]any{"name": a["name"], "amount": a["amount"]})
			}
			cs, _ := db.ListBy("service_cancellations", map[string]any{"service_id": svids, "status": []any{"bekliyor", "onaylandi", "fesih_bekliyor"}}, "-id", 1000, 0)
			for _, c := range cs {
				k := fmt.Sprint(c["service_id"])
				if canc[k] == nil {
					canc[k] = c
				}
			}
		}
		for _, s := range rows {
			if p := prods[fmt.Sprint(s["product_id"])]; p != nil {
				s["product_name"], s["panel"] = p["name"], p["panel"]
				s["disk_gb"], s["bandwidth_gb"], s["panel_plan"] = p["disk_gb"], p["bandwidth_gb"], p["panel_plan"]
			}
			if sv := srvs[fmt.Sprint(s["server_id"])]; sv != nil {
				s["server_name"] = sv["name"]
			}
			s["client_name"] = names[fmt.Sprint(s["user_id"])]
			rec := num(s["amount"])
			adl := addonsBy[fmt.Sprint(s["id"])]
			if adl == nil {
				adl = []map[string]any{}
			}
			for _, a := range adl {
				rec += num(a["amount"])
			}
			s["addons"], s["recurring"] = adl, math.Round(rec*100)/100
			if c := canc[fmt.Sprint(s["id"])]; c != nil {
				s["cancellation"] = map[string]any{"id": c["id"], "type": c["type"], "status": c["status"], "reason": c["reason"], "created_at": c["created_at"]}
			}
		}
		if rows == nil {
			rows = []map[string]any{}
		}
		if req.Query["id"] != "" {
			if len(rows) == 0 {
				return msg(404, "Hizmet bulunamadı.")
			}
			invs, _ := db.ListBy("invoices", map[string]any{"service_id": oneID}, "-id", 200, 0)
			logs, _ := db.ListBy("module_logs", map[string]any{"service_id": oneID}, "-id", 100, 0)
			if invs == nil {
				invs = []map[string]any{}
			}
			if logs == nil {
				logs = []map[string]any{}
			}
			return Response{Status: 200, Body: map[string]any{"service": rows[0], "invoices": invs, "logs": logs}}
		}
		return Response{Status: 200, Body: map[string]any{"services": rows}}
	case "PUT":
		id, _ := strconv.ParseInt(req.Query["id"], 10, 64)
		if id <= 0 {
			return msg(400, "Hizmet numarası eksik.")
		}
		svc, _ := db.Get("services", id)
		if svc == nil {
			return msg(404, "Hizmet bulunamadı.")
		}
		b, _ := req.Body.(map[string]any)
		action := str(b["action"])
		if action == "cancel_reject" || action == "cancel_approve" {
			cs, _ := db.List("service_cancellations", map[string]any{"service_id": id, "status": []any{"bekliyor", "onaylandi", "fesih_bekliyor"}}, 1, 0)
			if len(cs) == 0 {
				return msg(404, "Bu hizmet için açık iptal talebi yok.")
			}
			c := cs[0]
			stamp := time.Now().Format(time.RFC3339)
			if action == "cancel_reject" {
				if str(c["status"]) != "bekliyor" {
					return msg(400, "Yalnız bekleyen talep reddedilebilir.")
				}
				if _, err := db.Update("service_cancellations", c["id"], map[string]any{"status": "reddedildi", "admin_note": str(b["note"]), "decided_at": stamp}); err != nil {
					return msg(500, "Talep güncellenemedi.")
				}
				_, _ = db.Insert("module_logs", map[string]any{"service_id": id, "action": "cancel", "panel": "", "call": "iptal-talebi", "result": "Başarılı: iptal talebi reddedildi"})
				return Response{Status: 200, Body: map[string]any{"message": "İptal talebi reddedildi."}}
			}
			if str(c["status"]) == "bekliyor" && str(c["type"]) == "donem_sonu" {
				if _, err := db.Update("service_cancellations", c["id"], map[string]any{"status": "onaylandi", "admin_note": str(b["note"]), "decided_at": stamp}); err != nil {
					return msg(500, "Talep güncellenemedi.")
				}
				_, _ = db.Insert("module_logs", map[string]any{"service_id": id, "action": "cancel", "panel": "", "call": "iptal-talebi", "result": "Başarılı: dönem sonu iptali onaylandı; vade tarihinde faturalama fesih için işaretler, yenileme faturası kesilmez"})
				return Response{Status: 200, Body: map[string]any{"message": "Dönem sonu iptali onaylandı. Vade tarihinde faturalama hizmeti fesih için işaretler."}}
			}
			action = "terminate"
		}
		if cs := str(svc["status"]); !(action == "package" && cs == "beklemede") && !(action == "terminate" && cs == "beklemede" && str(svc["username"]) == "") {
			if gp, _ := db.Get("products", svc["product_id"]); gp != nil {
				if nm, off := moduleOff(db, str(gp["panel"])); off {
					return msg(400, nm+" modülü kapalı; panel eylemleri yapılamaz. Yönetim > Modüller sayfasından açın.")
				}
			}
		}
		if action == "usage" {
			if st := str(svc["status"]); st != "aktif" && st != "askida" {
				return msg(400, "Kullanım yalnız aktif veya askıdaki hizmetlerde okunur.")
			}
			return pullUsage(db, svc)
		}
		tr, ok := transitions[action]
		if action == "password" || action == "package" {
			tr, ok = struct{ from []string; to string }{[]string{"aktif", "askida"}, str(svc["status"])}, true
			if action == "package" {
				tr.from = append(tr.from, "beklemede")
			}
		}
		if !ok {
			return msg(400, "Geçersiz modül eylemi.")
		}
		cur := str(svc["status"])
		allowed := false
		for _, f := range tr.from {
			if f == cur {
				allowed = true
			}
		}
		if !allowed {
			return msg(400, "Bu eylem hizmetin mevcut durumunda yapılamaz.")
		}
		if action == "package" && cur == "beklemede" {
			return pendingPackage(db, svc, b)
		}
		prod, _ := db.Get("products", svc["product_id"])
		panel := ""
		if prod != nil {
			panel = str(prod["panel"])
		}
		mod, ok := modules[panel]
		if !ok {
			return msg(400, "Bu paket için tanımlı panel modülü yok.")
		}
		upd := map[string]any{"status": tr.to}
		if action == "terminate" && cur == "beklemede" && str(svc["username"]) == "" {
			// Panelde hesabı hiç açılmamış hizmet: panel çağrısı gerekmez, yalnız kayıt kapatılır.
			row, err := db.Update("services", id, upd)
			if err != nil {
				return msg(500, "Hizmet kaydı güncellenemedi.")
			}
			if oc, _ := db.List("service_cancellations", map[string]any{"service_id": id, "status": []any{"bekliyor", "onaylandi", "fesih_bekliyor"}}, 5, 0); len(oc) > 0 {
				for _, c := range oc {
					_, _ = db.Update("service_cancellations", c["id"], map[string]any{"status": "tamamlandi", "decided_at": time.Now().Format(time.RFC3339)})
				}
			}
			if open, _ := db.List("invoices", map[string]any{"service_id": id, "status": "odenmedi"}, 100, 0); len(open) > 0 {
				for _, iv := range open {
					_, _ = db.Update("invoices", iv["id"], map[string]any{"status": "iptal", "cancel_reason": "Hizmet feshedildi"})
				}
			}
			_, _ = db.Insert("module_logs", map[string]any{"service_id": id, "action": action, "panel": panel, "call": "kayit-kapatma", "result": "Başarılı: panelde hesap açılmamıştı, hizmet kaydı kapatıldı"})
			return Response{Status: 200, Body: map[string]any{"service": row, "message": "Hizmet kapatıldı (panelde hesap yoktu)."}}
		}
		var serverID any = svc["server_id"]
		if action == "create" {
			if sid := int64(num(b["server_id"])); sid > 0 {
				sv, _ := db.Get("servers", sid)
				if sv == nil || str(sv["panel"]) != panel {
					return msg(400, "Seçilen sunucu bu paketin paneliyle uyumlu değil.")
				}
				upd["server_id"] = sid
				serverID = sid
			} else if svc["server_id"] == nil {
				return msg(400, "Hesap açmak için önce bir sunucu seçin.")
			}
			if str(svc["username"]) == "" {
				upd["username"] = makeUsername(str(svc["domain"]))
			}
		}
		sv, _ := db.Get("servers", serverID)
		if sv == nil || sv["panel_id"] == nil {
			return msg(400, "Bu hizmetin sunucusuna bir panel bağlantısı atanmamış. Sunucular bölümünden bağlantı seçin.")
		}
		panelID := int64(num(sv["panel_id"]))
		username := str(svc["username"])
		if v, ok := upd["username"].(string); ok {
			username = v
		}
		plan := str(prod["panel_plan"])
		if plan == "" {
			plan = str(prod["name"])
		}
		fields := map[string]any{"username": username, "domain": str(svc["domain"])}
		switch action {
		case "create":
			fields["password"] = randPass()
			fields["plan"] = plan
			if cu, _ := db.Users(); cu != nil {
				for _, x := range cu {
					if fmt.Sprint(x["id"]) == fmt.Sprint(svc["user_id"]) && strings.Contains(str(x["login"]), "@") {
						fields["email"] = str(x["login"])
					}
				}
			}
		case "password":
			fields["password"] = randPass()
		case "package":
			if tid := int64(num(b["product_id"])); tid > 0 {
				np, _ := db.Get("products", tid)
				if np == nil {
					return msg(404, "Hedef paket bulunamadı.")
				}
				if act, _ := np["active"].(bool); !act {
					return msg(400, "Hedef paket satışa açık değil.")
				}
				if str(np["panel"]) != panel {
					return msg(400, "Hedef paket aynı panel türünde olmalı.")
				}
				if fmt.Sprint(np["id"]) == fmt.Sprint(svc["product_id"]) {
					return msg(400, "Hizmet zaten bu pakette.")
				}
				price := num(np["price_monthly"])
				if str(svc["cycle"]) == "yillik" {
					price = num(np["price_yearly"])
				}
				if price <= 0 {
					return msg(400, "Hedef paketin fiyatı tanımlı değil.")
				}
				plan = str(np["panel_plan"])
				if plan == "" {
					plan = str(np["name"])
				}
				upd["product_id"] = np["id"]
				upd["amount"] = price
			} else if p := str(b["plan"]); p != "" {
				plan = p
			}
			fields["plan"] = plan
		case "suspend":
			fields["reason"] = "Yönetici tarafından askıya alındı"
		}
		res, perr := db.PanelAccount(panelID, action, fields)
		okRes := perr == nil
		result := ""
		if perr != nil {
			result = perr.Error()
		} else if res != nil {
			if v, has := res["ok"].(bool); has && !v {
				okRes = false
			}
			result = str(res["message"])
		}
		callName := mod.calls[action]
		if callName == "" {
			callName = action
		}
		if !okRes {
			if result == "" {
				result = "Panel işlemi başarısız."
			}
			_, _ = db.Insert("module_logs", map[string]any{"service_id": id, "action": action, "panel": panel, "call": callName, "result": "HATA: " + result})
			if lr := strings.ToLower(result); (action == "create" || action == "package") && (strings.Contains(lr, "service plan") || strings.Contains(lr, "package") && (strings.Contains(lr, "not exist") || strings.Contains(lr, "no such") || strings.Contains(lr, "not found") || strings.Contains(lr, "invalid"))) {
				return msg(400, mod.name+" işlemi başarısız, hizmet durumu değişmedi: panelde \""+plan+"\" adlı bir paket (service plan) yok. Yönetim > Paketler'de bu paketi düzenleyip 'Panel plan adı' alanında paneldeki paketi seçin. (Panelin mesajı: "+result+")")
			}
			return msg(400, mod.name+" işlemi başarısız, hizmet durumu değişmedi: "+result)
		}
		if result == "" {
			result = "İşlem panelde tamamlandı."
		}
		row, err := db.Update("services", id, upd)
		if err != nil {
			return msg(500, "Panel işlemi yapıldı ancak hizmet kaydı güncellenemedi.")
		}
		if action == "terminate" {
			if oc, _ := db.List("service_cancellations", map[string]any{"service_id": id, "status": []any{"bekliyor", "onaylandi", "fesih_bekliyor"}}, 5, 0); len(oc) > 0 {
				for _, c := range oc {
					_, _ = db.Update("service_cancellations", c["id"], map[string]any{"status": "tamamlandi", "decided_at": time.Now().Format(time.RFC3339)})
				}
			}
			if open, _ := db.List("invoices", map[string]any{"service_id": id, "status": "odenmedi"}, 100, 0); len(open) > 0 {
				for _, iv := range open {
					_, _ = db.Update("invoices", iv["id"], map[string]any{"status": "iptal", "cancel_reason": "Hizmet feshedildi"})
				}
				result += fmt.Sprintf(" · %d ödenmemiş fatura iptal edildi", len(open))
			}
		}
		_, _ = db.Insert("module_logs", map[string]any{"service_id": id, "action": action, "panel": panel, "call": callName, "result": "Başarılı: " + result})
		return Response{Status: 200, Body: map[string]any{"service": row, "message": mod.name + ": " + result}}
	}
	return msg(405, "Bu yöntem desteklenmiyor.")
}
