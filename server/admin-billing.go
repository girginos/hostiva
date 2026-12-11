package main

import (
	"fmt"
	"math"
	"strconv"
	"strings"
	"time"
)

// Varsayılan ayarlar (settings tablosunda renew_days / suspend_days ile değiştirilir)
const (
	defRenewDays   = 14
	defSuspendDays = 5
)

func billingDays(db DB) (int, int) {
	r, s := defRenewDays, defSuspendDays
	if v, err := strconv.Atoi(setting(db, "renew_days", "")); err == nil && v >= 1 && v <= 60 {
		r = v
	}
	if v, err := strconv.Atoi(setting(db, "suspend_days", "")); err == nil && v >= 1 && v <= 90 {
		s = v
	}
	return r, s
}

func saveBillingDays(db DB, b map[string]any) Response {
	r, s := billingDays(db)
	if v, has := b["renew_days"]; has {
		n := int(num(v))
		if n < 1 || n > 60 {
			return msg(400, "Fatura kesim günü 1 ile 60 arasında olmalı.")
		}
		r = n
	}
	if v, has := b["suspend_days"]; has {
		n := int(num(v))
		if n < 1 || n > 90 {
			return msg(400, "Askıya alma günü 1 ile 90 arasında olmalı.")
		}
		s = n
	}
	oc := orderCancelDays(db)
	if v, has := b["order_cancel_days"]; has {
		n := int(num(v))
		if n < 0 || n > 90 {
			return msg(400, "Sipariş iptal günü 0 (kapalı) ile 90 arasında olmalı.")
		}
		oc = n
	}
	for k, val := range map[string]int{"renew_days": r, "suspend_days": s, "order_cancel_days": oc} {
		rows, _ := db.List("settings", map[string]any{"key": k}, 1, 0)
		vs := strconv.Itoa(val)
		if len(rows) > 0 {
			if _, err := db.Update("settings", rows[0]["id"], map[string]any{"value": vs, "updated_at": time.Now().Format(time.RFC3339)}); err != nil {
				return msg(500, "Ayar kaydedilemedi.")
			}
		} else if _, err := db.Insert("settings", map[string]any{"key": k, "value": vs}); err != nil {
			return msg(500, "Ayar kaydedilemedi.")
		}
	}
	return Response{Status: 200, Body: map[string]any{"settings": map[string]any{"renew_days": r, "suspend_days": s, "order_cancel_days": oc}}}
}

// orderCancelDays: ödenmeyen siparişin kaç gün sonra iptal edileceği; 0 = kapalı.
func orderCancelDays(db DB) int {
	if v, err := strconv.Atoi(setting(db, "order_cancel_days", "0")); err == nil && v >= 0 && v <= 90 {
		return v
	}
	return 0
}

// cancelStaleOrders: ödeme gelmemiş, hesabı açılmamış siparişleri iptal eder; indirim kodu hakkını geri verir.
func cancelStaleOrders(db DB, days int) []string {
	out := []string{}
	if days <= 0 {
		return out
	}
	cutoff := time.Now().AddDate(0, 0, -days).Format("2006-01-02")
	orders, _ := db.List("orders", map[string]any{"status": "beklemede"}, 1000, 0)
	for _, o := range orders {
		if ten(str(fmt.Sprint(o["created_at"]))) > cutoff || o["invoice_id"] == nil || o["service_id"] == nil {
			continue
		}
		inv, _ := db.Get("invoices", o["invoice_id"])
		svc, _ := db.Get("services", o["service_id"])
		if inv == nil || svc == nil || str(inv["status"]) != "odenmedi" || str(svc["status"]) != "beklemede" {
			continue
		}
		reason := fmt.Sprintf("%d gün içinde ödeme alınamadı (otomatik iptal)", days)
		if _, err := db.Update("invoices", inv["id"], map[string]any{"status": "iptal", "cancel_reason": reason}); err != nil {
			continue
		}
		_, _ = db.Update("services", svc["id"], map[string]any{"status": "feshedildi"})
		_, _ = db.Update("orders", o["id"], map[string]any{"status": "iptal"})
		if code := str(o["coupon_code"]); code != "" {
			if cs, _ := db.List("coupons", map[string]any{"code": code}, 1, 0); len(cs) > 0 {
				if us, _ := db.List("coupon_uses", map[string]any{"coupon_id": cs[0]["id"], "order_ref": str(o["domain"])}, 1, 0); len(us) > 0 {
					_, _ = db.Remove("coupon_uses", us[0]["id"])
					n, _ := db.Count("coupon_uses", map[string]any{"coupon_id": cs[0]["id"]})
					_, _ = db.Update("coupons", cs[0]["id"], map[string]any{"used_count": n})
				}
			}
		}
		_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "cancel", "panel": "", "call": "siparis-iptal", "result": "Başarılı (otomatik faturalama): " + str(inv["number"]) + " " + reason})
		out = append(out, "Sipariş iptal edildi: "+str(o["domain"])+" ("+str(inv["number"])+")")
	}
	return out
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
	}
	return 0
}

func setting(db DB, k, def string) string {
	rows, _ := db.List("settings", map[string]any{"key": k}, 1, 0)
	if len(rows) > 0 {
		if v, ok := rows[0]["value"].(string); ok && strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return def
}

func round2(x float64) float64 { return math.Round(x*100) / 100 }

func taxRate(db DB) float64 {
	r, err := strconv.ParseFloat(setting(db, "tax_rate", "20"), 64)
	if err != nil || r < 0 || r > 100 {
		return 20
	}
	return r
}

// renewalItems: yenileme kalemleri = paket taban fiyatı + hizmete bağlı eklentiler (indirim yenilemede uygulanmaz).
func renewalItems(db DB, svc map[string]any) ([]map[string]any, float64) {
	name := "Hosting"
	if p, _ := db.Get("products", svc["product_id"]); p != nil {
		name = str(p["name"])
	}
	cl := "Aylık"
	if str(svc["cycle"]) == "yillik" {
		cl = "Yıllık"
	}
	base := round2(num(svc["amount"]))
	items := []map[string]any{{"kind": "paket", "description": name + " — " + cl + " yenileme (" + str(svc["domain"]) + ")", "amount": base}}
	sum := base
	rows, _ := db.ListBy("service_addons", map[string]any{"service_id": svc["id"]}, "id", 100, 0)
	for _, r := range rows {
		amt := num(r["amount"])
		if r["addon_id"] != nil {
			if cat, _ := db.Get("addons", r["addon_id"]); cat != nil {
				if act, _ := cat["active"].(bool); !act {
					_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "addon-skip", "panel": "", "call": "yenileme", "result": "Eklenti yenilemeye girmedi (katalogda kapalı): " + str(r["name"])})
					continue
				}
				if str(r["cycle"]) != str(svc["cycle"]) {
					if str(svc["cycle"]) == "yillik" {
						amt = num(cat["price_yearly"])
					} else {
						amt = num(cat["price_monthly"])
					}
				}
			}
		}
		if amt < 0 {
			continue
		}
		amt = round2(amt)
		items = append(items, map[string]any{"kind": "eklenti", "description": "Eklenti: " + str(r["name"]), "amount": amt})
		sum += amt
	}
	return items, round2(sum)
}

// droppedAddons: hizmet -> katalogda kapatılmış, bu yüzden yenilemeye girmeyen eklenti adları.
func droppedAddons(db DB, sids []any) map[string][]string {
	out := map[string][]string{}
	if len(sids) == 0 {
		return out
	}
	rows, _ := db.List("service_addons", map[string]any{"service_id": sids}, 1000, 0)
	ids := []any{}
	for _, r := range rows {
		if r["addon_id"] != nil {
			ids = append(ids, r["addon_id"])
		}
	}
	if len(ids) == 0 {
		return out
	}
	off := map[string]bool{}
	cats, _ := db.List("addons", map[string]any{"id": ids}, 1000, 0)
	for _, c := range cats {
		if act, _ := c["active"].(bool); !act {
			off[fmt.Sprint(c["id"])] = true
		}
	}
	for _, r := range rows {
		if r["addon_id"] != nil && off[fmt.Sprint(r["addon_id"])] {
			k := fmt.Sprint(r["service_id"])
			out[k] = append(out[k], str(r["name"]))
		}
	}
	return out
}

func saveItems(db DB, inv map[string]any, items []map[string]any) {
	for _, it := range items {
		it["invoice_id"] = inv["id"]
		_, _ = db.Insert("invoice_items", it)
	}
}

func addInvoice(db DB, f map[string]any, sub float64) (map[string]any, error) {
	// İptal edilmiş aynı dönem kaydı çakışma sayılmasın: iptal faturanın dönem etiketi serbest bırakılır.
	if p := str(f["period"]); p != "" && f["service_id"] != nil {
		olds, _ := db.List("invoices", map[string]any{"service_id": f["service_id"], "period": p, "status": "iptal"}, 50, 0)
		for _, o := range olds {
			_, _ = db.Update("invoices", o["id"], map[string]any{"period": fmt.Sprintf("%s~iptal%v", p, o["id"])})
		}
	}
	rate := taxRate(db)
	sub = round2(sub)
	tax := round2(sub * rate / 100)
	f["subtotal"], f["tax_rate"], f["tax_amount"], f["amount"] = sub, rate, tax, round2(sub+tax)
	base := setting(db, "invoice_prefix", "HST-") + time.Now().Format("2006") + "-"
	seq := 0
	last, _ := db.ListBy("invoices", map[string]any{"number": map[string]any{"like": base}}, "-number", 1, 0)
	if len(last) > 0 {
		n := str(last[0]["number"])
		if strings.HasPrefix(n, base) {
			seq, _ = strconv.Atoi(strings.TrimPrefix(n, base))
		}
	}
	var lastErr error
	for try := 1; try <= 10; try++ {
		n := fmt.Sprintf("%s%04d", base, seq+try)
		f["number"] = n
		inv, err := db.Insert("invoices", f)
		if err == nil {
			return inv, nil
		}
		lastErr = err
		if isDup(err) {
			if c, _ := db.Count("invoices", map[string]any{"number": n}); c > 0 {
				continue
			}
		}
		return nil, err
	}
	return nil, lastErr
}

func msg(s int, m string) Response { return Response{Status: s, Body: map[string]any{"error": m}} }

func isDup(err error) bool {
	s := strings.ToLower(err.Error())
	return strings.Contains(s, "duplicate") || strings.Contains(s, "unique") || strings.Contains(s, "23505")
}

func ten(s string) string {
	if len(s) >= 10 {
		return s[:10]
	}
	return s
}

var panelCalls = map[string]string{
	"cpanel":      "suspendacct / unsuspendacct",
	"plesk":       "webspace set status",
	"directadmin": "CMD_API_SELECT_USERS",
}

// panelAction: hizmeti bağlı panelde askıya alır / açar. Başarılıysa nil döner.
func panelAction(db DB, svc map[string]any, action, reason string) (string, error) {
	prod, _ := db.Get("products", svc["product_id"])
	if prod == nil {
		return "", fmt.Errorf("paket bulunamadı")
	}
	panel := str(prod["panel"])
	sv, _ := db.Get("servers", svc["server_id"])
	if sv == nil || sv["panel_id"] == nil {
		return panel, fmt.Errorf("sunucuya panel bağlantısı atanmamış")
	}
	fields := map[string]any{"username": str(svc["username"]), "domain": str(svc["domain"])}
	if action == "suspend" {
		fields["reason"] = reason
	}
	res, err := db.PanelAccount(int64(num(sv["panel_id"])), action, fields)
	if err != nil {
		return panel, err
	}
	if res != nil {
		if v, has := res["ok"].(bool); has && !v {
			m := str(res["message"])
			if m == "" {
				m = "panel işlemi başarısız"
			}
			return panel, fmt.Errorf("%s", m)
		}
	}
	return panel, nil
}

func okDate(s string) bool {
	_, err := time.Parse("2006-01-02", s)
	return err == nil
}

// offers: indirim kodu ve eklenti kayıtları (yalnız yönetici; Handle yetkiyi önce denetler).
func offers(req Request, db DB, res string) Response {
	b, _ := req.Body.(map[string]any)
	id, _ := strconv.ParseInt(req.Query["id"], 10, 64)
	switch req.Method {
	case "GET":
		rows, err := db.ListBy(res, map[string]any{}, "-id", 500, 0)
		if err != nil {
			return msg(500, "Kayıtlar yüklenemedi.")
		}
		if rows == nil {
			rows = []map[string]any{}
		}
		return Response{Status: 200, Body: map[string]any{"rows": rows}}
	case "POST", "PUT":
		isNew := req.Method == "POST"
		if !isNew && id <= 0 {
			return msg(400, "Kayıt seçin.")
		}
		vals := map[string]any{}
		if act, ok := b["active"].(bool); ok {
			vals["active"] = act
		}
		if res == "coupons" {
			if _, has := b["code"]; has || isNew {
				code := strings.ToUpper(str(b["code"]))
				if len(code) < 3 || len(code) > 24 || strings.Trim(code, "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-") != "" {
					return msg(400, "Kod 3-24 karakter olmalı; yalnız harf, rakam, - ve _ kullanın.")
				}
				vals["code"] = code
			}
			if _, has := b["kind"]; has || isNew {
				k := str(b["kind"])
				v := num(b["value"])
				if k != "yuzde" && k != "sabit" {
					return msg(400, "İndirim türü yüzde veya sabit tutar olmalı.")
				}
				if v <= 0 || (k == "yuzde" && v > 100) {
					return msg(400, "İndirim değeri sıfırdan büyük olmalı (yüzde en fazla 100).")
				}
				vals["kind"], vals["value"] = k, v
			}
			for _, f := range []string{"valid_from", "valid_until"} {
				if _, has := b[f]; has {
					s := str(b[f])
					if s == "" {
						vals[f] = nil
					} else if !okDate(s) {
						return msg(400, "Tarih biçimi YYYY-AA-GG olmalı.")
					} else {
						vals[f] = s
					}
				}
			}
			if _, has := b["max_uses"]; has || isNew {
				m := num(b["max_uses"])
				if m < 0 {
					return msg(400, "Kullanım sınırı eksi olamaz (0 = sınırsız).")
				}
				vals["max_uses"] = int64(m)
			}
		} else {
			if _, has := b["name"]; has || isNew {
				n := str(b["name"])
				if n == "" || len(n) > 80 {
					return msg(400, "Eklenti adı gerekli (en fazla 80 karakter).")
				}
				vals["name"] = n
			}
			if _, has := b["description"]; has {
				vals["description"] = str(b["description"])
			}
			for _, f := range []string{"price_monthly", "price_yearly"} {
				if _, has := b[f]; has || isNew {
					if v := num(b[f]); v < 0 {
						return msg(400, "Fiyat eksi olamaz.")
					} else {
						vals[f] = round2(v)
					}
				}
			}
		}
		var row map[string]any
		var err error
		if isNew {
			row, err = db.Insert(res, vals)
		} else {
			if cur, _ := db.Get(res, id); cur == nil {
				return msg(404, "Kayıt bulunamadı.")
			}
			row, err = db.Update(res, id, vals)
		}
		if err != nil {
			if isDup(err) {
				return msg(409, "Bu kodla başka bir indirim kodu var.")
			}
			return msg(500, "Kayıt kaydedilemedi.")
		}
		st := 200
		if isNew {
			st = 201
		}
		return Response{Status: st, Body: map[string]any{"row": row}}
	}
	return msg(405, "Bu yöntem desteklenmiyor.")
}

const (
	remindAheadDays = 7 // vadesine bu kadar gün kalan faturalar hatırlatılır
	remindGapHours  = 72 // aynı faturaya 3 günde bir hatırlatma
)

// notifyNewInvoice: yeni kesilen faturayı müşterinin Destek sekmesine tek seferlik bildirir.
// reminded_at doluysa (daha önce bildirilmişse) bir daha göndermez; damga vurunca 3 günlük hatırlatma aralığı da başlar.
func notifyNewInvoice(db DB, adminID any, inv map[string]any) bool {
	if inv == nil || str(inv["reminded_at"]) != "" {
		return false
	}
	name := ""
	if us, _ := db.Users(); us != nil {
		for _, x := range us {
			if fmt.Sprint(x["id"]) == fmt.Sprint(inv["user_id"]) {
				name = str(x["name"])
				if name == "" {
					name = str(x["login"])
				}
			}
		}
	}
	stamp := time.Now().Format(time.RFC3339)
	due := ten(str(inv["due_date"]))
	t, err := db.Insert("tickets", map[string]any{"user_id": inv["user_id"], "user_name": name, "subject": "Yeni fatura: " + str(inv["number"]), "department": "fatura", "priority": "orta", "status": "yanitlandi", "updated_at": stamp})
	if err != nil || t == nil {
		return false
	}
	txt := fmt.Sprintf("Merhaba,\nYeni fatura kesildi: %s · %.2f TL · vade %s\n\nFaturayı müşteri panelinizin Faturalar bölümünden (#/panel) görüntüleyebilir, havale/EFT ile ödedikten sonra «Ödeme bildirdim» diyebilirsiniz.", str(inv["number"]), num(inv["amount"]), due)
	_, _ = db.Insert("ticket_replies", map[string]any{"ticket_id": t["id"], "user_id": adminID, "author": "Hostiva Faturalama", "is_staff": true, "message": txt})
	_, _ = db.Update("invoices", inv["id"], map[string]any{"reminded_at": stamp})
	return true
}

// remindRun: vadesi yaklaşan/geçen ödenmemiş faturaların müşterisine tek bir destek bildirimi bırakır.
// send false ise yalnız kaç müşteri ve fatura için gönderileceğini sayar.
func remindRun(db DB, adminID any, send bool) (int, int, []string) {
	_, suspendDays := billingDays(db)
	now := time.Now()
	td, _ := time.Parse("2006-01-02", now.Format("2006-01-02"))
	limit := now.AddDate(0, 0, remindAheadDays).Format("2006-01-02")
	invs, _ := db.ListBy("invoices", map[string]any{"status": []any{"odenmedi", "bildirildi"}, "due_date": map[string]any{"lte": limit}}, "due_date", 1000, 0)
	groups := map[string][]map[string]any{}
	order := []string{}
	for _, inv := range invs {
		if str(inv["status"]) == "bildirildi" && ten(str(inv["due_date"])) >= now.Format("2006-01-02") {
			continue
		}
		k := fmt.Sprint(inv["user_id"])
		if _, ok := groups[k]; !ok {
			order = append(order, k)
		}
		groups[k] = append(groups[k], inv)
	}
	recent := func(inv map[string]any) bool {
		s := str(inv["reminded_at"])
		if s == "" {
			return false
		}
		t, err := time.Parse(time.RFC3339, s)
		if err != nil {
			return true
		}
		return now.Sub(t) < remindGapHours*time.Hour
	}
	names := map[string]string{}
	if send {
		us, _ := db.Users()
		for _, x := range us {
			n := str(x["name"])
			if n == "" {
				n = str(x["login"])
			}
			names[fmt.Sprint(x["id"])] = n
		}
	}
	cust, count := 0, 0
	errs := []string{}
	for _, k := range order {
		list := groups[k]
		fresh, late := false, false
		for _, inv := range list {
			_ = inv
			if !recent(inv) {
				fresh = true
			}
			if ten(str(inv["due_date"])) < td.Format("2006-01-02") {
				late = true
			}
		}
		if !fresh {
			continue
		}
		if !send {
			cust++
			count += len(list)
			continue
		}
		lines := []string{}
		noteLines := []string{}
		for _, inv := range list {
			due, _ := time.Parse("2006-01-02", ten(str(inv["due_date"])))
			d := int(math.Round(due.Sub(td).Hours() / 24))
			st := fmt.Sprintf("vadesine %d gün var", d)
			if d == 0 {
				st = "vadesi bugün"
			} else if d < 0 {
				st = fmt.Sprintf("%d gün gecikmiş", -d)
			}
			line := fmt.Sprintf("• %s · %.2f TL · vade %s (%s)", str(inv["number"]), num(inv["amount"]), ten(str(inv["due_date"])), st)
			if str(inv["status"]) == "bildirildi" {
				noteLines = append(noteLines, line)
			} else {
				lines = append(lines, line)
			}
		}
		txt := "Merhaba,\n"
		if len(lines) > 0 {
			txt += "Aşağıdaki faturalarınızın ödemesi yaklaşıyor veya gecikmiş durumda:\n" + strings.Join(lines, "\n") + fmt.Sprintf("\n\nÖdemeyi havale/EFT ile yapıp Faturalar bölümünden «Ödeme bildirdim» diyebilirsiniz. Vadesi %d gün geçen ödenmemiş faturanın hizmeti askıya alınır; ödeme onaylanınca yeniden açılır.", suspendDays)
		}
		if len(noteLines) > 0 {
			if len(lines) > 0 {
				txt += "\n\n"
			}
			txt += "Bildiriminiz onay bekliyor, vadesi geçti:\n" + strings.Join(noteLines, "\n") + "\n\nÖdeme bildiriminiz yönetici tarafından kontrol edilecek. Dekontunuzu destek talebine ekleyerek onayı hızlandırabilirsiniz; onaylanana kadar hizmetiniz kendiliğinden askıya alınmaz."
		}
		prio := "orta"
		if late {
			prio = "yuksek"
		}
		stamp := now.Format(time.RFC3339)
		t, err := db.Insert("tickets", map[string]any{"user_id": list[0]["user_id"], "user_name": names[k], "subject": "Ödeme hatırlatması", "department": "fatura", "priority": prio, "status": "yanitlandi", "updated_at": stamp})
		if err != nil || t == nil {
			errs = append(errs, "Hatırlatma bırakılamadı: "+names[k])
			continue
		}
		_, _ = db.Insert("ticket_replies", map[string]any{"ticket_id": t["id"], "user_id": adminID, "author": "Hostiva Faturalama", "is_staff": true, "message": txt})
		for _, inv := range list {
			_, _ = db.Update("invoices", inv["id"], map[string]any{"reminded_at": stamp})
		}
		cust++
		count += len(list)
	}
	return cust, count, errs
}

// pendingNotified: vadesi geçmiş, yönetici onayı bekleyen ödeme bildirimleri.
func pendingNotified(db DB) []map[string]any {
	td, _ := time.Parse("2006-01-02", time.Now().Format("2006-01-02"))
	invs, _ := db.ListBy("invoices", map[string]any{"status": "bildirildi", "due_date": map[string]any{"lt": td.Format("2006-01-02")}}, "due_date", 200, 0)
	names := map[string]string{}
	if us, _ := db.Users(); us != nil {
		for _, x := range us {
			n := str(x["name"])
			if n == "" {
				n = str(x["login"])
			}
			names[fmt.Sprint(x["id"])] = n
		}
	}
	out := []map[string]any{}
	for _, inv := range invs {
		domain := ""
		if inv["service_id"] != nil {
			if s, _ := db.Get("services", inv["service_id"]); s != nil {
				domain = str(s["domain"])
			}
		}
		due, _ := time.Parse("2006-01-02", ten(str(inv["due_date"])))
		out = append(out, map[string]any{"id": inv["id"], "number": inv["number"], "amount": inv["amount"], "due_date": inv["due_date"], "client_name": names[fmt.Sprint(inv["user_id"])], "domain": domain, "days_late": int(math.Round(td.Sub(due).Hours() / 24))})
	}
	return out
}

func Handle(req Request, db DB) Response {
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	if str(u["role"]) != "yonetici" {
		return msg(403, "Bu işlem için yetkiniz yok.")
	}
	if res := req.Query["res"]; res == "coupons" || res == "addons" {
		return offers(req, db, res)
	}
	renewDays, suspendDays := billingDays(db)
	if req.Method == "PUT" {
		b, _ := req.Body.(map[string]any)
		return saveBillingDays(db, b)
	}
	if req.Method == "GET" {
		pc, pi, _ := remindRun(db, u["id"], false)
		return Response{Status: 200, Body: map[string]any{"pending_notified": pendingNotified(db), "settings": map[string]any{"renew_days": renewDays, "suspend_days": suspendDays, "order_cancel_days": orderCancelDays(db)}, "pending_reminders": pc, "pending_reminder_invoices": pi}}
	}
	if req.Method != "POST" {
		return msg(405, "Bu yöntem desteklenmiyor.")
	}
	if rb, _ := req.Body.(map[string]any); str(rb["action"]) == "remind" {
		c, n, errs := remindRun(db, u["id"], true)
		return Response{Status: 200, Body: map[string]any{"reminded": c, "reminder_invoices": n, "errors": errs}}
	}

	now := time.Now()
	today := now.Format("2006-01-02")
	renewLimit := now.AddDate(0, 0, renewDays).Format("2006-01-02")
	suspendLimit := now.AddDate(0, 0, -suspendDays).Format("2006-01-02")

	created, skipped := 0, 0
	suspended, resumed := 0, 0
	errs := []string{}
	details := []string{}

	// 1) Yenileme faturaları
	active, err := db.List("services", map[string]any{"status": "aktif"}, 1000, 0)
	if err != nil {
		return msg(500, "Hizmetler okunamadı.")
	}
	for _, s := range active {
		due := ten(str(s["next_due"]))
		if len(due) < 10 || due > renewLimit {
			continue
		}
		if cs, _ := db.List("service_cancellations", map[string]any{"service_id": s["id"], "type": "donem_sonu", "status": []any{"onaylandi", "fesih_bekliyor"}}, 1, 0); len(cs) > 0 {
			if due <= today && str(cs[0]["status"]) == "onaylandi" {
				if _, merr := db.Update("service_cancellations", cs[0]["id"], map[string]any{"status": "fesih_bekliyor"}); merr == nil {
					_, _ = db.Insert("module_logs", map[string]any{"service_id": s["id"], "action": "cancel", "panel": "", "call": "iptal-talebi", "result": "Başarılı (otomatik faturalama): dönem sonu geldi, fesih için işaretlendi; yenileme faturası kesilmedi"})
					details = append(details, "Fesih için işaretlendi: "+str(s["domain"]))
				}
			}
			continue
		}
		ritems, rsub := renewalItems(db, s)
		newInv, ierr := addInvoice(db, map[string]any{
			"user_id": s["user_id"], "service_id": s["id"], "period": due,
			"status": "odenmedi", "due_date": due,
		}, rsub)
		if ierr != nil {
			if isDup(ierr) {
				skipped++
			} else {
				errs = append(errs, fmt.Sprintf("%s: fatura kesilemedi", str(s["domain"])))
			}
			continue
		}
		saveItems(db, newInv, ritems)
		notifyNewInvoice(db, u["id"], newInv)
		created++
		details = append(details, "Fatura kesildi: "+str(s["domain"])+" ("+due+")")
	}

	// 2) Vadesi 5+ gün geçmiş ödenmemiş faturaların hizmetlerini askıya al
	overdue, _ := db.List("invoices", map[string]any{"status": "odenmedi", "due_date": map[string]any{"lte": suspendLimit}}, 1000, 0)
	done := map[string]bool{}
	for _, inv := range overdue {
		if inv["service_id"] == nil {
			continue
		}
		key := fmt.Sprint(inv["service_id"])
		if done[key] {
			continue
		}
		done[key] = true
		svc, _ := db.Get("services", inv["service_id"])
		if svc == nil || str(svc["status"]) != "aktif" {
			continue
		}
		panel, perr := panelAction(db, svc, "suspend", "Ödenmemiş fatura (otomatik faturalama)")
		call := panelCalls[panel]
		if perr != nil {
			errs = append(errs, fmt.Sprintf("%s askıya alınamadı: %s", str(svc["domain"]), perr.Error()))
			_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "suspend", "panel": panel, "call": call, "result": "HATA (otomatik faturalama): " + perr.Error()})
			continue
		}
		if _, uerr := db.Update("services", svc["id"], map[string]any{"status": "askida"}); uerr != nil {
			errs = append(errs, str(svc["domain"])+": panelde askıya alındı ama kayıt güncellenemedi")
			continue
		}
		_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "suspend", "panel": panel, "call": call, "result": "Başarılı (otomatik faturalama): " + str(inv["number"]) + " vadesi geçti"})
		suspended++
		details = append(details, "Askıya alındı: "+str(svc["domain"]))
	}

	// 3) Ödemesi yapılmış, otomatik askıya alınmış hizmetleri aç
	held, _ := db.List("services", map[string]any{"status": "askida"}, 1000, 0)
	for _, svc := range held {
		open, _ := db.Count("invoices", map[string]any{"service_id": svc["id"], "status": "odenmedi", "due_date": map[string]any{"lte": suspendLimit}})
		if open > 0 {
			continue
		}
		logs, _ := db.ListBy("module_logs", map[string]any{"service_id": svc["id"], "action": []any{"suspend", "unsuspend"}}, "-id", 1, 0)
		if len(logs) == 0 || str(logs[0]["action"]) != "suspend" || !strings.Contains(str(logs[0]["result"]), "otomatik faturalama") || strings.HasPrefix(str(logs[0]["result"]), "HATA") {
			continue
		}
		paid, _ := db.Count("invoices", map[string]any{"service_id": svc["id"], "status": "odendi"})
		if paid == 0 {
			continue
		}
		panel, perr := panelAction(db, svc, "unsuspend", "")
		call := panelCalls[panel]
		if perr != nil {
			errs = append(errs, fmt.Sprintf("%s askıdan çıkarılamadı: %s", str(svc["domain"]), perr.Error()))
			_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "unsuspend", "panel": panel, "call": call, "result": "HATA (otomatik faturalama): " + perr.Error()})
			continue
		}
		if _, uerr := db.Update("services", svc["id"], map[string]any{"status": "aktif"}); uerr != nil {
			errs = append(errs, str(svc["domain"])+": panelde açıldı ama kayıt güncellenemedi")
			continue
		}
		_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "unsuspend", "panel": panel, "call": call, "result": "Başarılı (otomatik faturalama): ödeme alındı"})
		resumed++
		details = append(details, "Askıdan çıkarıldı: "+str(svc["domain"]))
	}

	// 3b) Ödenmeyen siparişlerin süreyle iptali
	cancelled := cancelStaleOrders(db, orderCancelDays(db))
	details = append(details, cancelled...)

	// 4) Vade hatırlatmaları (uygulama içi bildirim)
	rc, ri, rerrs := remindRun(db, u["id"], true)
	errs = append(errs, rerrs...)
	if rc > 0 {
		details = append(details, fmt.Sprintf("Hatırlatma bırakıldı: %d müşteri, %d fatura", rc, ri))
	}

	return Response{Status: 200, Body: map[string]any{
		"reminded": rc, "reminder_invoices": ri,
		"orders_cancelled": len(cancelled),
		"ran_at": today, "created": created, "skipped": skipped, "suspended": suspended, "resumed": resumed,
		"errors": errs, "details": details,
		"settings": map[string]any{"renew_days": renewDays, "suspend_days": suspendDays, "order_cancel_days": orderCancelDays(db)},
	}}
}
