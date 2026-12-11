package main

import (
	"crypto/rand"
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"
)

// panel yanıtından MB cinsinden değer okur; bulunamazsa ok=false.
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
		u := 1.0
		switch {
		case strings.HasSuffix(s, "tb") || strings.HasSuffix(s, "t"):
			u = 1024 * 1024
		case strings.HasSuffix(s, "gb") || strings.HasSuffix(s, "g"):
			u = 1024
		case strings.HasSuffix(s, "kb") || strings.HasSuffix(s, "k"):
			u = 1.0 / 1024
		case strings.HasSuffix(s, "mb") || strings.HasSuffix(s, "m"):
			u = 1
		default:
			u = mul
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

// refreshUsage panelden 'info' çeker ve kaydeder. Dönüş: güncel kayıt, hata mesajı.
func refreshUsage(db DB, svc map[string]any, action string) (map[string]any, string) {
	if str(svc["username"]) == "" || svc["server_id"] == nil {
		return nil, "Hizmetin panel hesabı henüz hazır değil."
	}
	sv, _ := db.Get("servers", svc["server_id"])
	if sv == nil || sv["panel_id"] == nil {
		return nil, "Bu hizmet için panel bağlantısı yok."
	}
	panel := ""
	if p, _ := db.Get("products", svc["product_id"]); p != nil {
		panel = str(p["panel"])
	}
	res, err := db.PanelAccount(int64(num(sv["panel_id"])), "usage", map[string]any{"username": str(svc["username"]), "domain": str(svc["domain"])})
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
		bw, hb = findUsage(res, []string{"bandwidth_used_mb", "bandwidthused", "bandwidth_used", "bandwidth_usage", "bandwidth", "bw_used", "bandwidth_used_gb", "traffic_used_mb", "traffic_used"}, 0)
		if !hd && !hb {
			ok = false
			m = "Panel kullanım bilgisi döndürmedi."
		}
	}
	if !ok {
		if m == "" {
			m = "panel işlemi başarısız"
		}
		_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": action, "panel": panel, "call": "usage", "result": "HATA: " + m})
		return nil, "Panel kullanım bilgisini vermedi: " + m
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
		return nil, "Kullanım okundu ancak kaydedilemedi."
	}
	_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": action, "panel": panel, "call": "usage", "result": fmt.Sprintf("Başarılı: disk %.0f MB, trafik %.0f MB", disk, bw)})
	return row, ""
}

func refreshMine(req Request, db DB, u map[string]any) Response {
	body, _ := req.Body.(map[string]any)
	svc, _ := db.Get("services", int64(num(body["service_id"])))
	if svc == nil || fmt.Sprint(svc["user_id"]) != fmt.Sprint(u["id"]) {
		return msg(404, "Hizmet bulunamadı.")
	}
	if str(svc["status"]) != "aktif" {
		return msg(400, "Kullanım yalnız aktif hizmetlerde okunur.")
	}
	row, e := refreshUsage(db, svc, "musteri-kullanim")
	if e != "" {
		return msg(400, e)
	}
	return Response{Status: 200, Body: map[string]any{"disk_used_mb": row["disk_used_mb"], "bandwidth_used_mb": row["bandwidth_used_mb"], "usage_at": row["usage_at"]}}
}

func msg(s int, m string) Response { return Response{Status: s, Body: map[string]any{"error": m}} }

func str(v any) string { s, _ := v.(string); return strings.TrimSpace(s) }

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

func round2(x float64) float64 { return math.Round(x*100) / 100 }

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

var bankKeys = []string{"bank_name", "bank_holder", "bank_iban", "bank_note"}

func loadBank(db DB) map[string]any {
	out := map[string]any{}
	for _, k := range bankKeys {
		out[k] = ""
	}
	rows, _ := db.List("settings", map[string]any{"key": []any{"bank_name", "bank_holder", "bank_iban", "bank_note"}}, 20, 0)
	for _, r := range rows {
		out[str(r["key"])] = fmt.Sprint(r["value"])
	}
	return out
}

func loadCompany(db DB) map[string]any {
	out := map[string]any{"company_name": "", "company_tax_no": "", "company_address": ""}
	rows, _ := db.List("settings", map[string]any{"key": []any{"company_name", "company_tax_no", "company_address"}}, 10, 0)
	for _, r := range rows {
		out[str(r["key"])] = fmt.Sprint(r["value"])
	}
	return out
}

func notifyPayment(req Request, db DB, u map[string]any) Response {
	body, _ := req.Body.(map[string]any)
	id := int64(num(body["invoice_id"]))
	if id <= 0 {
		return msg(400, "Fatura seçilmedi.")
	}
	inv, _ := db.Get("invoices", id)
	if inv == nil || fmt.Sprint(inv["user_id"]) != fmt.Sprint(u["id"]) {
		return msg(404, "Fatura bulunamadı.")
	}
	if str(inv["status"]) != "odenmedi" {
		return msg(400, "Yalnız ödenmemiş faturalar için ödeme bildirilebilir.")
	}
	note := str(body["note"])
	if len([]rune(note)) > 500 {
		return msg(400, "Not en fazla 500 karakter olabilir.")
	}
	row, err := db.Update("invoices", id, map[string]any{"status": "bildirildi", "payment_note": note, "reject_reason": "", "notified_at": time.Now().Format(time.RFC3339)})
	if err != nil {
		return msg(500, "Ödeme bildirimi kaydedilemedi.")
	}
	return Response{Status: 200, Body: map[string]any{"invoice": row}}
}

func loginMine(req Request, db DB, u map[string]any) Response {
	body, _ := req.Body.(map[string]any)
	svc, _ := db.Get("services", int64(num(body["service_id"])))
	if svc == nil || fmt.Sprint(svc["user_id"]) != fmt.Sprint(u["id"]) {
		return msg(404, "Hizmet bulunamadı.")
	}
	if str(svc["status"]) != "aktif" {
		return msg(400, "Panele giriş yalnız aktif hizmetlerde yapılır.")
	}
	if str(svc["username"]) == "" || svc["server_id"] == nil {
		return msg(400, "Hizmetin panel hesabı henüz hazır değil.")
	}
	sv, _ := db.Get("servers", svc["server_id"])
	if sv == nil || sv["panel_id"] == nil {
		return msg(400, "Bu hizmet için panel bağlantısı yok. Lütfen destek talebi açın.")
	}
	panel := ""
	if p, _ := db.Get("products", svc["product_id"]); p != nil {
		panel = str(p["panel"])
	}
	if panel == "directadmin" {
		return msg(400, "DirectAdmin tek tıkla girişi desteklemez. Kullanıcı adınızla giriş yapın; gerekirse parolayı sıfırlayın.")
	}
	if mr, _ := db.List("modules", map[string]any{"kind": panel}, 1, 0); len(mr) > 0 {
		if en, _ := mr[0]["enabled"].(bool); !en {
			return msg(400, "Bu panel modülü şu an kapalı. Lütfen destek talebi açın.")
		}
	}
	res, err := db.PanelAccount(int64(num(sv["panel_id"])), "login", map[string]any{"username": str(svc["username"]), "domain": str(svc["domain"])})
	m, link, ok := "", "", err == nil
	if err != nil {
		m = err.Error()
	} else if res != nil {
		if v, has := res["ok"].(bool); has && !v {
			ok = false
		}
		m = str(res["message"])
		link = str(res["url"])
		if d, isMap := res["data"].(map[string]any); isMap && link == "" {
			link = str(d["url"])
		}
	} else {
		ok = false
	}
	if ok && !(strings.HasPrefix(link, "https://") || strings.HasPrefix(link, "http://")) {
		ok = false
		if m == "" {
			m = "panel giriş adresi vermedi"
		}
	}
	if !ok {
		if m == "" {
			m = "panel işlemi başarısız"
		}
		_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "musteri-giris", "panel": panel, "call": "login", "result": "HATA: " + m})
		return msg(400, "Panele otomatik giriş yapılamadı. Lütfen daha sonra deneyin veya destek talebi açın.")
	}
	_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "musteri-giris", "panel": panel, "call": "login", "result": "Başarılı: müşteri tek kullanımlık giriş adresi aldı"})
	return Response{Status: 200, Body: map[string]any{"url": link}}
}

func resetPassword(req Request, db DB, u map[string]any) Response {
	body, _ := req.Body.(map[string]any)
	sid := fmt.Sprint(int64(num(body["service_id"])))
	if sid == "0" {
		return msg(400, "Hizmet seçilmedi.")
	}
	svc, _ := db.Get("services", int64(num(body["service_id"])))
	if svc == nil || fmt.Sprint(svc["user_id"]) != fmt.Sprint(u["id"]) {
		return msg(404, "Hizmet bulunamadı.")
	}
	if str(svc["status"]) != "aktif" {
		return msg(400, "Parola yalnız aktif hizmetlerde sıfırlanabilir.")
	}
	if str(svc["username"]) == "" || svc["server_id"] == nil {
		return msg(400, "Hizmetin panel hesabı henüz hazır değil.")
	}
	sv, _ := db.Get("servers", svc["server_id"])
	if sv == nil || sv["panel_id"] == nil {
		return msg(400, "Bu hizmet için panel bağlantısı yok. Lütfen destek talebi açın.")
	}
	panel := ""
	if p, _ := db.Get("products", svc["product_id"]); p != nil {
		panel = str(p["panel"])
	}
	if mr, _ := db.List("modules", map[string]any{"kind": panel}, 1, 0); len(mr) > 0 {
		if en, _ := mr[0]["enabled"].(bool); !en {
			return msg(400, "Bu panel modülü şu an kapalı. Lütfen destek talebi açın.")
		}
	}
	pass := randPass()
	res, err := db.PanelAccount(int64(num(sv["panel_id"])), "password", map[string]any{"username": str(svc["username"]), "domain": str(svc["domain"]), "password": pass})
	ok := err == nil
	m := ""
	if err != nil {
		m = err.Error()
	} else if res != nil {
		if v, has := res["ok"].(bool); has && !v {
			ok = false
		}
		m = str(res["message"])
	}
	if !ok {
		if m == "" {
			m = "panel işlemi başarısız"
		}
		_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "musteri-parola", "panel": panel, "call": "password", "result": "HATA: " + m})
		return msg(400, "Parola sıfırlanamadı. Lütfen daha sonra deneyin veya destek talebi açın.")
	}
	_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "musteri-parola", "panel": panel, "call": "password", "result": "Başarılı: müşteri parola sıfırladı"})
	return Response{Status: 200, Body: map[string]any{"password": pass, "username": str(svc["username"])}}
}

func myOrder(db DB, u map[string]any, b map[string]any) (map[string]any, map[string]any) {
	id, _ := strconv.ParseInt(fmt.Sprint(b["order_id"]), 10, 64)
	if id <= 0 {
		return nil, nil
	}
	o, _ := db.Get("orders", id)
	if o == nil || fmt.Sprint(o["user_id"]) != fmt.Sprint(u["id"]) {
		return nil, nil
	}
	inv, _ := db.Get("invoices", o["invoice_id"])
	return o, inv
}

func cancelMine(db DB, u map[string]any, b map[string]any) Response {
	o, inv := myOrder(db, u, b)
	if o == nil || inv == nil {
		return msg(404, "Sipariş bulunamadı.")
	}
	if str(o["status"]) == "iptal" || str(inv["status"]) == "iptal" {
		return msg(400, "Bu sipariş zaten iptal edilmiş.")
	}
	if str(inv["status"]) == "bildirildi" {
		return msg(400, "Ödeme bildiriminiz inceleniyor; siparişi iptal etmek için destek talebi açın.")
	}
	if str(inv["status"]) != "odenmedi" {
		return msg(400, "Ödemesi alınmış sipariş iptal edilemez; iade talebi açabilirsiniz.")
	}
	svc, _ := db.Get("services", o["service_id"])
	if svc != nil && str(svc["status"]) != "beklemede" {
		return msg(400, "Hesabınız kurulmuş; sipariş iptal edilemez. Destek talebi açın.")
	}
	_, _ = db.Update("invoices", inv["id"], map[string]any{"status": "iptal", "cancel_reason": "Müşteri isteğiyle iptal"})
	_, _ = db.Update("orders", o["id"], map[string]any{"status": "iptal"})
	if svc != nil {
		_, _ = db.Update("services", svc["id"], map[string]any{"status": "feshedildi"})
	}
	if code := str(o["coupon_code"]); code != "" {
		if cs, _ := db.List("coupons", map[string]any{"code": code}, 1, 0); len(cs) > 0 {
			if uses, _ := db.List("coupon_uses", map[string]any{"coupon_id": cs[0]["id"], "order_ref": str(o["domain"])}, 1, 0); len(uses) > 0 {
				_, _ = db.Remove("coupon_uses", uses[0]["id"])
				n, _ := db.Count("coupon_uses", map[string]any{"coupon_id": cs[0]["id"]})
				_, _ = db.Update("coupons", cs[0]["id"], map[string]any{"used_count": n})
			}
		}
	}
	lf := map[string]any{"action": "cancel", "panel": "", "call": "fatura", "result": "Başarılı: Müşteri " + str(inv["number"]) + " faturasını ve siparişini iptal etti; kapasite ve kupon hakkı geri verildi"}
	if inv["service_id"] != nil {
		lf["service_id"] = inv["service_id"]
	}
	_, _ = db.Insert("module_logs", lf)
	return Response{Status: 200, Body: map[string]any{"ok": true}}
}

func refundRequestMine(db DB, u map[string]any, b map[string]any) Response {
	o, inv := myOrder(db, u, b)
	if o == nil || inv == nil {
		return msg(404, "Sipariş bulunamadı.")
	}
	if str(inv["status"]) != "odendi" {
		return msg(400, "İade talebi yalnız ödenmiş siparişler için açılır.")
	}
	subject := "İade talebi: " + str(inv["number"])
	if ex, _ := db.List("tickets", map[string]any{"user_id": u["id"], "subject": subject, "status": []any{"acik", "yanitlandi"}}, 1, 0); len(ex) > 0 {
		return msg(409, "Bu sipariş için açık bir iade talebiniz zaten var.")
	}
	note := str(b["message"])
	if len([]rune(note)) < 5 {
		return msg(400, "İade nedeninizi kısaca yazın.")
	}
	if len([]rune(note)) > 500 {
		return msg(400, "Neden en fazla 500 karakter olabilir.")
	}
	name := str(u["name"])
	if name == "" {
		name = str(u["login"])
	}
	now := time.Now().Format(time.RFC3339)
	t, err := db.Insert("tickets", map[string]any{"user_id": u["id"], "user_name": name, "subject": subject, "department": "satis", "priority": "orta", "status": "acik", "updated_at": now})
	if err != nil {
		return msg(500, "Talep açılamadı.")
	}
	txt := fmt.Sprintf("Sipariş #%v · Fatura %s · Alan adı: %s · Tutar: %.2f TL\nMüşteri nedeni: %s", o["id"], str(inv["number"]), str(o["domain"]), num(inv["amount"]), note)
	_, _ = db.Insert("ticket_replies", map[string]any{"ticket_id": t["id"], "user_id": u["id"], "author": name, "is_staff": false, "message": txt})
	return Response{Status: 201, Body: map[string]any{"ticket": t}}
}

var openCancel = []any{"bekliyor", "onaylandi", "fesih_bekliyor"}

func requestCancel(db DB, u map[string]any, b map[string]any) Response {
	svc, _ := db.Get("services", int64(num(b["service_id"])))
	if svc == nil || fmt.Sprint(svc["user_id"]) != fmt.Sprint(u["id"]) {
		return msg(404, "Hizmet bulunamadı.")
	}
	if st := str(svc["status"]); st != "aktif" && st != "askida" {
		return msg(400, "İptal talebi yalnız aktif veya asıdaki hizmetler için açılır.")
	}
	typ := str(b["type"])
	if typ != "hemen" && typ != "donem_sonu" {
		return msg(400, "İptal zamanını seçin: hemen veya dönem sonunda.")
	}
	reason := str(b["reason"])
	if len([]rune(reason)) < 5 {
		return msg(400, "İptal nedenini kısaca yazın.")
	}
	if len([]rune(reason)) > 500 {
		return msg(400, "Açıklama en fazla 500 karakter olabilir.")
	}
	if n, _ := db.Count("service_cancellations", map[string]any{"service_id": svc["id"], "status": openCancel}); n > 0 {
		return msg(409, "Bu hizmet için açık bir iptal talebiniz zaten var.")
	}
	row, err := db.Insert("service_cancellations", map[string]any{"service_id": svc["id"], "user_id": u["id"], "type": typ, "reason": reason, "status": "bekliyor"})
	if err != nil {
		return msg(409, "Bu hizmet için açık bir iptal talebiniz zaten var.")
	}
	_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "cancel", "panel": "", "call": "iptal-talebi", "result": "Başarılı: müşteri iptal talebi açtı (" + typ + ")"})
	return Response{Status: 201, Body: map[string]any{"cancellation": row}}
}

func withdrawCancel(db DB, u map[string]any, b map[string]any) Response {
	svc, _ := db.Get("services", int64(num(b["service_id"])))
	if svc == nil || fmt.Sprint(svc["user_id"]) != fmt.Sprint(u["id"]) {
		return msg(404, "Hizmet bulunamadı.")
	}
	cs, _ := db.List("service_cancellations", map[string]any{"service_id": svc["id"], "user_id": u["id"], "status": "bekliyor"}, 1, 0)
	if len(cs) == 0 {
		return msg(400, "Geri çekilecek bekleyen talep yok. Onaylanmış talepler için destek talebi açın.")
	}
	if _, err := db.Update("service_cancellations", cs[0]["id"], map[string]any{"status": "geri_cekildi", "decided_at": time.Now().Format(time.RFC3339)}); err != nil {
		return msg(500, "Talep geri çekilemedi.")
	}
	_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "cancel", "panel": "", "call": "iptal-talebi", "result": "Başarılı: müşteri iptal talebini geri çekti"})
	return Response{Status: 200, Body: map[string]any{"ok": true}}
}

func Handle(req Request, db DB) Response {
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	if req.Method == "POST" {
		if b, _ := req.Body.(map[string]any); str(b["action"]) == "notify" {
			return notifyPayment(req, db, u)
		} else if str(b["action"]) == "cancel_order" {
			return cancelMine(db, u, b)
		} else if str(b["action"]) == "refund_request" {
			return refundRequestMine(db, u, b)
		} else if str(b["action"]) == "cancel_service" {
			return requestCancel(db, u, b)
		} else if str(b["action"]) == "withdraw_cancel" {
			return withdrawCancel(db, u, b)
		} else if str(b["action"]) == "login" {
			return loginMine(req, db, u)
		} else if str(b["action"]) == "usage" {
			return refreshMine(req, db, u)
		}
		return resetPassword(req, db, u)
	}
	if req.Method != "GET" {
		return msg(405, "Bu yöntem desteklenmiyor.")
	}
	services, err := db.ListBy("services", map[string]any{"user_id": u["id"]}, "-id", 500, 0)
	if err != nil {
		return msg(500, "Hizmetler yüklenemedi.")
	}
	invoices, err := db.ListBy("invoices", map[string]any{"user_id": u["id"]}, "-id", 500, 0)
	if err != nil {
		return msg(500, "Faturalar yüklenemedi.")
	}
	pids, sids, svids := []any{}, []any{}, []any{}
	for _, s := range services {
		pids = append(pids, s["product_id"])
		svids = append(svids, s["id"])
		if s["server_id"] != nil {
			sids = append(sids, s["server_id"])
		}
	}
	prods, srvs := map[string]map[string]any{}, map[string]map[string]any{}
	lastLog := map[string]map[string]any{}
	if len(pids) > 0 {
		rows, _ := db.List("products", map[string]any{"id": pids}, 1000, 0)
		for _, r := range rows {
			prods[fmt.Sprint(r["id"])] = r
		}
	}
	if len(sids) > 0 {
		rows, _ := db.List("servers", map[string]any{"id": sids}, 1000, 0)
		for _, r := range rows {
			srvs[fmt.Sprint(r["id"])] = r
		}
	}
	cancels := map[string]map[string]any{}
	if len(svids) > 0 {
		crows, _ := db.ListBy("service_cancellations", map[string]any{"service_id": svids}, "-id", 1000, 0)
		for _, r := range crows {
			k := fmt.Sprint(r["service_id"])
			if cancels[k] == nil {
				cancels[k] = map[string]any{"type": r["type"], "status": r["status"], "reason": r["reason"], "admin_note": r["admin_note"], "created_at": r["created_at"]}
			}
		}
	}
	if len(svids) > 0 {
		rows, _ := db.ListBy("module_logs", map[string]any{"service_id": svids}, "-id", 1000, 0)
		for _, r := range rows {
			k := fmt.Sprint(r["service_id"])
			if lastLog[k] == nil {
				lastLog[k] = r
			}
		}
	}
	domains := map[string]any{}
	openInv := map[string]map[string]any{}
	for _, i := range invoices {
		if st := str(i["status"]); st == "odenmedi" || st == "bildirildi" {
			k := fmt.Sprint(i["service_id"])
			if o := openInv[k]; o == nil || fmt.Sprint(i["due_date"]) < fmt.Sprint(o["due_date"]) {
				openInv[k] = i
			}
		}
	}
	addonsBy := map[string][]map[string]any{}
	if len(svids) > 0 {
		ars, _ := db.ListBy("service_addons", map[string]any{"service_id": svids}, "id", 1000, 0)
		for _, a := range ars {
			k := fmt.Sprint(a["service_id"])
			addonsBy[k] = append(addonsBy[k], map[string]any{"name": a["name"], "amount": a["amount"]})
		}
	}
	for _, s := range services {
		k := fmt.Sprint(s["id"])
		domains[k] = s["domain"]
		rec := num(s["amount"])
		adl := addonsBy[k]
		if adl == nil {
			adl = []map[string]any{}
		}
		for _, a := range adl {
			rec += num(a["amount"])
		}
		s["addons"], s["recurring"] = adl, round2(rec)
		if c := cancels[k]; c != nil {
			s["cancellation"] = c
		}
		if p := prods[fmt.Sprint(s["product_id"])]; p != nil {
			s["product_name"] = p["name"]
			s["panel"] = p["panel"]
			s["disk_gb"] = p["disk_gb"]
			s["bandwidth_gb"] = p["bandwidth_gb"]
			s["sites"] = p["sites"]
			s["emails"] = p["emails"]
		}
		if sv := srvs[fmt.Sprint(s["server_id"])]; sv != nil {
			s["hostname"] = strings.TrimSpace(fmt.Sprint(sv["hostname"]))
			s["server_name"] = sv["name"]
			s["server_ip"] = strings.TrimSpace(fmt.Sprint(sv["ip"]))
			for _, col := range []string{"ns1", "ns2", "mail_host", "login_url"} {
				if sv[col] != nil {
					s[col] = strings.TrimSpace(fmt.Sprint(sv[col]))
				}
			}
		}
		if o := openInv[k]; o != nil {
			s["open_invoice"] = map[string]any{"id": o["id"], "number": o["number"], "amount": o["amount"], "due_date": o["due_date"]}
		}
		if l := lastLog[k]; l != nil {
			r := str(l["result"])
			s["last_action"] = map[string]any{"action": l["action"], "ok": strings.HasPrefix(r, "Başarılı"), "at": l["created_at"]}
		}
	}
	svcByID := map[string]map[string]any{}
	for _, s := range services {
		svcByID[fmt.Sprint(s["id"])] = s
	}
	itemsBy := map[string][]map[string]any{}
	if len(invoices) > 0 {
		iids := []any{}
		for _, i := range invoices {
			iids = append(iids, i["id"])
		}
		its, _ := db.ListBy("invoice_items", map[string]any{"invoice_id": iids}, "id", 1000, 0)
		for _, it := range its {
			k := fmt.Sprint(it["invoice_id"])
			itemsBy[k] = append(itemsBy[k], map[string]any{"kind": it["kind"], "description": it["description"], "amount": it["amount"]})
		}
	}
	for _, i := range invoices {
		if its := itemsBy[fmt.Sprint(i["id"])]; len(its) > 0 {
			i["items"] = its
		}
		i["domain"] = domains[fmt.Sprint(i["service_id"])]
		if s := svcByID[fmt.Sprint(i["service_id"])]; s != nil {
			i["product_name"] = s["product_name"]
			i["cycle"] = s["cycle"]
		}
	}
	if services == nil {
		services = []map[string]any{}
	}
	if invoices == nil {
		invoices = []map[string]any{}
	}
	sd := 5
	if srows, _ := db.List("settings", map[string]any{"key": "suspend_days"}, 1, 0); len(srows) > 0 {
		if n, err := strconv.Atoi(strings.TrimSpace(fmt.Sprint(srows[0]["value"]))); err == nil && n >= 1 && n <= 90 {
			sd = n
		}
	}
	return Response{Status: 200, Body: map[string]any{"services": services, "invoices": invoices, "bank": loadBank(db), "billing": loadCompany(db), "suspend_days": sd}}
}
