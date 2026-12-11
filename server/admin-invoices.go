package main

import (
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"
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

func isDup(err error) bool {
	s := strings.ToLower(err.Error())
	return strings.Contains(s, "duplicate") || strings.Contains(s, "unique") || strings.Contains(s, "23505")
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

// addInvoice: ara toplamdan KDV ve genel toplamı hesaplar, sıralı numara verip kaydeder.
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

var prefixRe = regexp.MustCompile(`^[A-Za-z0-9/-]{0,12}$`)

var billKeys = []string{"tax_rate", "invoice_prefix", "company_name", "company_tax_no", "company_address"}

func loadBilling(db DB) map[string]any {
	return map[string]any{
		"tax_rate": taxRate(db), "invoice_prefix": setting(db, "invoice_prefix", "HST-"),
		"company_name": setting(db, "company_name", ""), "company_tax_no": setting(db, "company_tax_no", ""),
		"company_address": setting(db, "company_address", ""),
	}
}

func saveBilling(req Request, db DB) Response {
	b, _ := req.Body.(map[string]any)
	vals := map[string]string{}
	if v, has := b["tax_rate"]; has {
		r := num(v)
		if r < 0 || r > 100 {
			return msg(400, "KDV oranı 0 ile 100 arasında olmalı.")
		}
		vals["tax_rate"] = strconv.FormatFloat(r, 'f', -1, 64)
	}
	if v, has := b["invoice_prefix"]; has {
		p := str(v)
		if !prefixRe.MatchString(p) || p == "" {
			return msg(400, "Fatura öneki en fazla 12 karakter olmalı; yalnız harf, rakam, tire ve eğik çizgi (örn. HST-).")
		}
		vals["invoice_prefix"] = p
	}
	for _, k := range []string{"company_name", "company_tax_no", "company_address"} {
		if v, has := b[k]; has {
			s := str(v)
			if len([]rune(s)) > 300 {
				return msg(400, "Alan en fazla 300 karakter olabilir.")
			}
			vals[k] = s
		}
	}
	for k, val := range vals {
		rows, _ := db.List("settings", map[string]any{"key": k}, 1, 0)
		if len(rows) > 0 {
			if _, err := db.Update("settings", rows[0]["id"], map[string]any{"value": val, "updated_at": time.Now().Format(time.RFC3339)}); err != nil {
				return msg(500, "Ayar kaydedilemedi.")
			}
		} else if _, err := db.Insert("settings", map[string]any{"key": k, "value": val}); err != nil {
			return msg(500, "Ayar kaydedilemedi.")
		}
	}
	return Response{Status: 200, Body: map[string]any{"billing": loadBilling(db)}}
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

func saveBank(req Request, db DB) Response {
	b, _ := req.Body.(map[string]any)
	for _, k := range bankKeys {
		v, has := b[k]
		if !has {
			continue
		}
		val := str(v)
		if len([]rune(val)) > 300 {
			return msg(400, "Alan en fazla 300 karakter olabilir.")
		}
		rows, _ := db.List("settings", map[string]any{"key": k}, 1, 0)
		if len(rows) > 0 {
			if _, err := db.Update("settings", rows[0]["id"], map[string]any{"value": val, "updated_at": time.Now().Format(time.RFC3339)}); err != nil {
				return msg(500, "Ayar kaydedilemedi.")
			}
		} else if _, err := db.Insert("settings", map[string]any{"key": k, "value": val}); err != nil {
			return msg(500, "Ayar kaydedilemedi.")
		}
	}
	return Response{Status: 200, Body: map[string]any{"bank": loadBank(db)}}
}

// unsuspendService: ödemesi alınan askıdaki hizmeti bağlı panelde açar.
func unsuspendService(db DB, svc map[string]any) string {
	prod, _ := db.Get("products", svc["product_id"])
	panel := ""
	if prod != nil {
		panel = str(prod["panel"])
	}
	logf := func(r string) {
		_, _ = db.Insert("module_logs", map[string]any{"service_id": svc["id"], "action": "unsuspend", "panel": panel, "call": "unsuspend", "result": r})
	}
	sv, _ := db.Get("servers", svc["server_id"])
	if sv == nil || sv["panel_id"] == nil {
		logf("HATA (ödeme onayı): sunucuya panel bağlantısı atanmamış")
		return "Hizmet panelde açılamadı: sunucuya panel bağlantısı atanmamış."
	}
	res, err := db.PanelAccount(int64(num(sv["panel_id"])), "unsuspend", map[string]any{"username": str(svc["username"]), "domain": str(svc["domain"])})
	m := ""
	failed := err != nil
	if err != nil {
		m = err.Error()
	} else if res != nil {
		if v, has := res["ok"].(bool); has && !v {
			failed = true
		}
		m = str(res["message"])
	}
	if failed {
		if m == "" {
			m = "panel işlemi başarısız"
		}
		logf("HATA (ödeme onayı): " + m)
		return "Hizmet panelde açılamadı: " + m
	}
	if _, uerr := db.Update("services", svc["id"], map[string]any{"status": "aktif"}); uerr != nil {
		return "Panelde açıldı ama hizmet kaydı güncellenemedi."
	}
	logf("Başarılı (ödeme onayı): fatura onaylandı")
	return ""
}

func logInv(db DB, svcID any, action, result string) {
	f := map[string]any{"action": action, "panel": "", "call": "fatura", "result": result}
	if svcID != nil {
		f["service_id"] = svcID
	}
	_, _ = db.Insert("module_logs", f)
}

// releaseHold: iptal edilen siparişin kupon kullanım hakkını geri verir.
func releaseHold(db DB, o map[string]any) {
	code := str(o["coupon_code"])
	if code == "" {
		return
	}
	cs, _ := db.List("coupons", map[string]any{"code": code}, 1, 0)
	if len(cs) == 0 {
		return
	}
	uses, _ := db.List("coupon_uses", map[string]any{"coupon_id": cs[0]["id"], "order_ref": str(o["domain"])}, 1, 0)
	if len(uses) == 0 {
		return
	}
	_, _ = db.Remove("coupon_uses", uses[0]["id"])
	n, _ := db.Count("coupon_uses", map[string]any{"coupon_id": cs[0]["id"]})
	_, _ = db.Update("coupons", cs[0]["id"], map[string]any{"used_count": n})
}

// cancelUnpaid: ödenmemiş faturayı iptal eder; ilk siparişin faturasıysa sipariş, hizmet (kapasite) ve kupon da geri alınır.
func cancelUnpaid(db DB, inv map[string]any, reason, who string) (map[string]any, error) {
	row, err := db.Update("invoices", inv["id"], map[string]any{"status": "iptal", "cancel_reason": reason})
	if err != nil {
		return nil, err
	}
	res := "Başarılı: " + who + " faturayı iptal etti (" + str(inv["number"]) + ")"
	orders, _ := db.List("orders", map[string]any{"invoice_id": inv["id"]}, 1, 0)
	if len(orders) > 0 && str(orders[0]["status"]) != "iptal" {
		o := orders[0]
		_, _ = db.Update("orders", o["id"], map[string]any{"status": "iptal"})
		if o["service_id"] != nil {
			if svc, _ := db.Get("services", o["service_id"]); svc != nil && str(svc["status"]) == "beklemede" {
				_, _ = db.Update("services", svc["id"], map[string]any{"status": "feshedildi"})
			}
		}
		releaseHold(db, o)
		res += "; sipariş iptal edildi, sunucu kapasitesi ve kupon hakkı geri verildi"
	}
	if reason != "" {
		res += " · Neden: " + reason
	}
	logInv(db, inv["service_id"], "cancel", res)
	return row, nil
}

// invPanel: iade sırasında bağlı panelde askıya alma veya fesih yapar.
func invPanel(db DB, svc map[string]any, action string) string {
	sv, _ := db.Get("servers", svc["server_id"])
	if sv == nil || sv["panel_id"] == nil {
		return "Sunucuya panel bağlantısı atanmamış."
	}
	fields := map[string]any{"username": str(svc["username"]), "domain": str(svc["domain"])}
	if action == "suspend" {
		fields["reason"] = "Fatura iadesi"
	}
	res, err := db.PanelAccount(int64(num(sv["panel_id"])), action, fields)
	if err != nil {
		return err.Error()
	}
	if res != nil {
		if v, has := res["ok"].(bool); has && !v {
			m := str(res["message"])
			if m == "" {
				m = "panel işlemi başarısız"
			}
			return m
		}
	}
	return ""
}

func refundInvoice(db DB, inv map[string]any, b map[string]any) Response {
	if str(inv["status"]) != "odendi" {
		return msg(400, "Yalnız ödenmiş faturalar iade edilebilir.")
	}
	total, already := num(inv["amount"]), num(inv["refunded_amount"])
	left := round2(total - already)
	amt := round2(num(b["amount"]))
	if amt <= 0 {
		return msg(400, "İade tutarını yazın.")
	}
	if amt > left {
		return msg(400, fmt.Sprintf("İade tutarı en fazla %.2f TL olabilir.", left))
	}
	reason := str(b["reason"])
	if len([]rune(reason)) < 3 {
		return msg(400, "İade nedenini yazın.")
	}
	if len([]rune(reason)) > 300 {
		return msg(400, "İade nedeni en fazla 300 karakter olabilir.")
	}
	act := str(b["service_action"])
	if act != "suspend" && act != "terminate" {
		act = "none"
	}
	var svc map[string]any
	if inv["service_id"] != nil {
		svc, _ = db.Get("services", inv["service_id"])
	}
	if act != "none" && svc == nil {
		return msg(400, "Faturaya bağlı hizmet bulunamadı.")
	}
	sst := ""
	if svc != nil {
		sst = str(svc["status"])
	}
	newSvc, panelDone := "", false
	switch act {
	case "suspend":
		if sst != "aktif" {
			return msg(400, "Yalnız aktif hizmet askıya alınabilir.")
		}
		if e := invPanel(db, svc, "suspend"); e != "" {
			logInv(db, inv["service_id"], "refund", "HATA (iade): panelde askıya alınamadı: "+e)
			return msg(400, "Hizmet panelde askıya alınamadı, iade kaydedilmedi: "+e)
		}
		newSvc, panelDone = "askida", true
	case "terminate":
		if sst == "feshedildi" {
			return msg(400, "Hizmet zaten feshedilmiş.")
		}
		if (sst == "aktif" || sst == "askida") && str(svc["username"]) != "" {
			if e := invPanel(db, svc, "terminate"); e != "" {
				logInv(db, inv["service_id"], "refund", "HATA (iade): panelde silinemedi: "+e)
				return msg(400, "Hesap panelde silinemedi, iade kaydedilmedi: "+e)
			}
			panelDone = true
		}
		newSvc = "feshedildi"
	}
	newTotal := round2(already + amt)
	full := newTotal >= total
	// İade edilen tutarın KDV payı: fatura KDV'si orantılı; tam iadede kalan KDV'nin tamamı (yuvarlama farkı kalmaz).
	taxDone := num(inv["refund_tax"])
	taxShare := 0.0
	if total > 0 {
		taxShare = round2(amt * num(inv["tax_amount"]) / total)
	}
	if full || taxDone+taxShare > num(inv["tax_amount"]) {
		taxShare = round2(num(inv["tax_amount"]) - taxDone)
	}
	if taxShare < 0 {
		taxShare = 0
	}
	upd := map[string]any{"refunded_amount": newTotal, "refund_tax": round2(taxDone + taxShare), "refunded_at": time.Now().Format(time.RFC3339)}
	if prev := str(inv["refund_reason"]); prev != "" {
		upd["refund_reason"] = prev + "\n" + reason
	} else {
		upd["refund_reason"] = reason
	}
	if full {
		upd["status"] = "iade"
	}
	row, err := db.Update("invoices", inv["id"], upd)
	if err != nil {
		return msg(500, "İade kaydedilemedi.")
	}
	if newSvc != "" {
		_, _ = db.Update("services", svc["id"], map[string]any{"status": newSvc})
	}
	if full {
		if orders, _ := db.List("orders", map[string]any{"invoice_id": inv["id"]}, 1, 0); len(orders) > 0 {
			_, _ = db.Update("orders", orders[0]["id"], map[string]any{"status": "iade"})
		}
	}
	r := fmt.Sprintf("Başarılı: %s için %.2f TL iade kaydedildi (KDV payı %.2f TL; %s; gerçek para gönderilmedi) · Neden: %s", str(inv["number"]), amt, taxShare, map[bool]string{true: "tam iade", false: "kısmi iade"}[full], reason)
	switch {
	case newSvc == "askida":
		r += " · Hizmet panelde askıya alındı"
	case newSvc == "feshedildi" && panelDone:
		r += " · Hesap panelde silindi"
	case newSvc == "feshedildi":
		r += " · Hizmet kapatıldı"
	}
	logInv(db, inv["service_id"], "refund", r)
	return Response{Status: 200, Body: map[string]any{"invoice": row, "full": full}}
}

// unpayInvoice: yanlışlıkla ödendi işaretlenen faturayı ödenmedi'ye döndürür, hizmet vadesini geri alır.
func unpayInvoice(db DB, inv map[string]any) Response {
	if str(inv["status"]) != "odendi" {
		return msg(400, "Yalnız ödenmiş faturalar geri alınabilir.")
	}
	if num(inv["refunded_amount"]) > 0 {
		return msg(400, "İade kaydı olan fatura ödenmedi'ye döndürülemez.")
	}
	row, err := db.Update("invoices", inv["id"], map[string]any{"status": "odenmedi", "paid_at": nil})
	if err != nil {
		return msg(500, "Fatura güncellenemedi.")
	}
	warn := ""
	res := "Başarılı: " + str(inv["number"]) + " ödendi işareti geri alındı, fatura yeniden ödenmedi"
	if inv["service_id"] != nil {
		if svc, _ := db.Get("services", inv["service_id"]); svc != nil && str(svc["status"]) != "feshedildi" {
			if d, perr := time.Parse("2006-01-02", firstTen(str(svc["next_due"]))); perr == nil {
				if str(svc["cycle"]) == "yillik" {
					d = d.AddDate(-1, 0, 0)
				} else {
					d = d.AddDate(0, -1, 0)
				}
				_, _ = db.Update("services", svc["id"], map[string]any{"next_due": d.Format("2006-01-02")})
				res += "; hizmet vadesi " + d.Format("2006-01-02") + " olarak geri alındı"
			}
			if str(svc["status"]) == "aktif" || str(svc["status"]) == "askida" {
				warn = "Hizmet panelde olduğu gibi duruyor; gerekirse hizmeti ayrıca askıya alın."
			}
		}
	}
	logInv(db, inv["service_id"], "unpay", res)
	body := map[string]any{"invoice": row}
	if warn != "" {
		body["warning"] = warn
	}
	return Response{Status: 200, Body: body}
}

// notifyNewInvoice: yeni kesilen faturayı müşterinin Destek sekmesine tek seferlik bildirir (reminded_at doluysa göndermez).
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
	t, err := db.Insert("tickets", map[string]any{"user_id": inv["user_id"], "user_name": name, "subject": "Yeni fatura: " + str(inv["number"]), "department": "fatura", "priority": "orta", "status": "yanitlandi", "updated_at": stamp})
	if err != nil || t == nil {
		return false
	}
	txt := fmt.Sprintf("Merhaba,\nYeni fatura kesildi: %s · %.2f TL · vade %s\n\nFaturayı müşteri panelinizin Faturalar bölümünden (#/panel) görüntüleyebilir, havale/EFT ile ödedikten sonra «Ödeme bildirdim» diyebilirsiniz.", str(inv["number"]), num(inv["amount"]), strings.TrimSpace(fmt.Sprint(inv["due_date"]))[:10])
	_, _ = db.Insert("ticket_replies", map[string]any{"ticket_id": t["id"], "user_id": adminID, "author": "Hostiva Faturalama", "is_staff": true, "message": txt})
	_, _ = db.Update("invoices", inv["id"], map[string]any{"reminded_at": stamp})
	return true
}

func Handle(req Request, db DB) Response {
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	if str(u["role"]) != "yonetici" {
		return msg(403, "Bu işlem için yetkiniz yok.")
	}
	today := time.Now().Format("2006-01-02")
	switch req.Method {
	case "GET":
		filter := map[string]any{}
		if s := req.Query["status"]; s != "" {
			filter["status"] = s
		}
		oneID, _ := strconv.ParseInt(req.Query["id"], 10, 64)
		if req.Query["id"] != "" {
			if oneID <= 0 {
				return msg(404, "Fatura bulunamadı.")
			}
			filter["id"] = oneID
		}
		rows, err := db.ListBy("invoices", filter, "-id", 1000, 0)
		if err != nil {
			return msg(500, "Faturalar yüklenemedi.")
		}
		if req.Query["id"] != "" && len(rows) == 0 {
			return msg(404, "Fatura bulunamadı.")
		}
		sids := []any{}
		for _, i := range rows {
			if i["service_id"] != nil {
				sids = append(sids, i["service_id"])
			}
		}
		domains, names := map[string]any{}, map[string]any{}
		if len(sids) > 0 {
			ss, _ := db.List("services", map[string]any{"id": sids}, 1000, 0)
			for _, s := range ss {
				domains[fmt.Sprint(s["id"])] = s["domain"]
			}
		}
		users, _ := db.Users()
		for _, x := range users {
			names[fmt.Sprint(x["id"])] = x["name"]
		}
		itemsBy := map[string][]map[string]any{}
		if len(rows) > 0 {
			iids := []any{}
			for _, i := range rows {
				iids = append(iids, i["id"])
			}
			its, _ := db.ListBy("invoice_items", map[string]any{"invoice_id": iids}, "id", 1000, 0)
			for _, it := range its {
				k := fmt.Sprint(it["invoice_id"])
				itemsBy[k] = append(itemsBy[k], map[string]any{"kind": it["kind"], "description": it["description"], "amount": it["amount"]})
			}
		}
		dropped := droppedAddons(db, sids)
		for _, i := range rows {
			if d := dropped[fmt.Sprint(i["service_id"])]; len(d) > 0 && (str(i["status"]) == "odenmedi" || str(i["status"]) == "bildirildi") {
				i["dropped_addons"] = d
			}
			if its := itemsBy[fmt.Sprint(i["id"])]; len(its) > 0 {
				i["items"] = its
			}
			i["domain"] = domains[fmt.Sprint(i["service_id"])]
			i["client_name"] = names[fmt.Sprint(i["user_id"])]
		}
		if rows == nil {
			rows = []map[string]any{}
		}
		if req.Query["id"] != "" {
			var orderID any
			if os, _ := db.List("orders", map[string]any{"invoice_id": oneID}, 1, 0); len(os) > 0 {
				orderID = os[0]["id"]
			}
			return Response{Status: 200, Body: map[string]any{"invoice": rows[0], "order_id": orderID}}
		}
		return Response{Status: 200, Body: map[string]any{"invoices": rows, "bank": loadBank(db), "billing": loadBilling(db)}}
	case "POST":
		b, _ := req.Body.(map[string]any)
		sid := int64(num(b["service_id"]))
		if sid <= 0 {
			return msg(400, "Hizmet seçin.")
		}
		svc, _ := db.Get("services", sid)
		if svc == nil || str(svc["status"]) == "feshedildi" {
			return msg(400, "Hizmet bulunamadı veya feshedilmiş.")
		}
		open, _ := db.Count("invoices", map[string]any{"service_id": sid, "status": "odenmedi"})
		if open > 0 {
			return msg(409, "Bu hizmetin zaten ödenmemiş bir faturası var.")
		}
		due := str(svc["next_due"])
		if len(due) < 10 {
			due = today
		}
		ritems, rsub := renewalItems(db, svc)
		inv, err := addInvoice(db, map[string]any{
			"user_id": svc["user_id"], "service_id": sid,
			"status": "odenmedi", "due_date": due[:10], "period": due[:10],
		}, rsub)
		if err != nil {
			if isDup(err) {
				return msg(409, "Bu dönem için fatura zaten kesilmiş.")
			}
			return msg(500, "Fatura oluşturulamadı.")
		}
		saveItems(db, inv, ritems)
		notifyNewInvoice(db, u["id"], inv)
		return Response{Status: 201, Body: map[string]any{"invoice": inv}}
	case "PUT":
		if req.Query["settings"] == "billing" {
			return saveBilling(req, db)
		}
		if req.Query["settings"] == "bank" {
			return saveBank(req, db)
		}
		id, _ := strconv.ParseInt(req.Query["id"], 10, 64)
		if id <= 0 {
			return msg(400, "Fatura numarası eksik.")
		}
		inv, _ := db.Get("invoices", id)
		if inv == nil {
			return msg(404, "Fatura bulunamadı.")
		}
		b, _ := req.Body.(map[string]any)
		switch str(b["action"]) {
		case "refund":
			return refundInvoice(db, inv, b)
		case "unpay":
			return unpayInvoice(db, inv)
		}
		if st := str(inv["status"]); st != "odenmedi" && st != "bildirildi" {
			return msg(400, "Yalnız ödenmemiş veya bildirilmiş faturalar iptal edilebilir veya onaylanabilir.")
		}
		switch str(b["action"]) {
		case "reject":
			if str(inv["status"]) != "bildirildi" {
				return msg(400, "Bu faturada bekleyen ödeme bildirimi yok.")
			}
			rreason := strings.TrimSpace(str(b["reason"]))
			if len([]rune(rreason)) < 3 {
				return msg(400, "Reddetme nedenini yazın (en az 3 karakter).")
			}
			if len([]rune(rreason)) > 300 {
				rreason = string([]rune(rreason)[:300])
			}
			row, err := db.Update("invoices", id, map[string]any{"status": "odenmedi", "reject_reason": rreason})
			if err != nil {
				return msg(500, "Fatura güncellenemedi.")
			}
			return Response{Status: 200, Body: map[string]any{"invoice": row}}
		case "cancel":
			creason := strings.TrimSpace(str(b["reason"]))
			if len([]rune(creason)) < 3 {
				return msg(400, "İptal nedenini yazın (en az 3 karakter).")
			}
			if len([]rune(creason)) > 300 {
				creason = string([]rune(creason)[:300])
			}
			row, err := cancelUnpaid(db, inv, creason, "Yönetici")
			if err != nil {
				return msg(500, "Fatura güncellenemedi.")
			}
			return Response{Status: 200, Body: map[string]any{"invoice": row}}
		case "paid":
			row, err := db.Update("invoices", id, map[string]any{"status": "odendi", "paid_at": time.Now().Format(time.RFC3339)})
			if err != nil {
				return msg(500, "Fatura güncellenemedi.")
			}
			if inv["service_id"] != nil {
				svc, _ := db.Get("services", inv["service_id"])
				if svc != nil && str(svc["status"]) != "feshedildi" {
					base, perr := time.Parse("2006-01-02", firstTen(str(svc["next_due"])))
					if perr != nil {
						base, _ = time.Parse("2006-01-02", today)
					}
					if str(svc["cycle"]) == "yillik" {
						base = base.AddDate(1, 0, 0)
					} else {
						base = base.AddDate(0, 1, 0)
					}
					// Geç ödemede vade bugünden sonraya gelene kadar dönem ekle
					for i := 0; i < 600 && base.Format("2006-01-02") <= today; i++ {
						if str(svc["cycle"]) == "yillik" {
							base = base.AddDate(1, 0, 0)
						} else {
							base = base.AddDate(0, 1, 0)
						}
					}
					_, _ = db.Update("services", svc["id"], map[string]any{"next_due": base.Format("2006-01-02")})
					if str(svc["status"]) == "askida" {
						left, _ := db.Count("invoices", map[string]any{"service_id": svc["id"], "status": []any{"odenmedi", "bildirildi"}, "due_date": map[string]any{"lt": today}})
						if left == 0 {
							if w := unsuspendService(db, svc); w != "" {
								return Response{Status: 200, Body: map[string]any{"invoice": row, "warning": w}}
							}
							return Response{Status: 200, Body: map[string]any{"invoice": row, "unsuspended": true}}
						}
					}
				}
			}
			return Response{Status: 200, Body: map[string]any{"invoice": row}}
		}
		return msg(400, "Geçersiz işlem.")
	}
	return msg(405, "Bu yöntem desteklenmiyor.")
}

func firstTen(s string) string {
	if len(s) >= 10 {
		return s[:10]
	}
	return s
}
