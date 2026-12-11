package main

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var emailRe = regexp.MustCompile(`^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,24}$`)

var domainRe = regexp.MustCompile(`^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$`)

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

func randCode(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return strings.ToUpper(hex.EncodeToString(b))
}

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

func addInvoice(db DB, f map[string]any, sub float64) (map[string]any, error) {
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

type quote struct {
	base, addons, discount float64
	items                  []map[string]any
	coupon                 map[string]any
	addonRows              []map[string]any
}

func dateOnly(v any) string {
	s := fmt.Sprint(v)
	if v == nil || len(s) < 10 {
		return ""
	}
	return s[:10]
}

// calcQuote: tüm tutarlar veritabanından hesaplanır.
func calcQuote(db DB, p map[string]any, cycle, domain string, addonIDs any, code string) (*quote, Response, bool) {
	q := &quote{}
	q.base = num(p["price_monthly"])
	cl := "Aylık"
	if cycle == "yillik" {
		q.base = num(p["price_yearly"])
		cl = "Yıllık"
	}
	q.items = append(q.items, map[string]any{"kind": "paket", "description": str(p["name"]) + " — " + cl + " hosting (" + domain + ")", "amount": round2(q.base)})
	ids := []any{}
	seen := map[int64]bool{}
	if arr, ok := addonIDs.([]any); ok {
		for _, a := range arr {
			id := int64(num(a))
			if id > 0 && !seen[id] {
				seen[id] = true
				ids = append(ids, id)
			}
		}
	}
	if len(ids) > 0 {
		rows, _ := db.List("addons", map[string]any{"id": ids, "active": true}, 100, 0)
		if len(rows) != len(ids) {
			return nil, msg(400, "Seçtiğiniz eklentilerden biri artık satışta değil."), false
		}
		for _, a := range rows {
			pr := num(a["price_monthly"])
			if cycle == "yillik" {
				pr = num(a["price_yearly"])
			}
			q.addons += pr
			q.addonRows = append(q.addonRows, map[string]any{"addon_id": a["id"], "name": str(a["name"]), "amount": round2(pr), "cycle": cycle})
			q.items = append(q.items, map[string]any{"kind": "eklenti", "description": "Eklenti: " + str(a["name"]), "amount": round2(pr)})
		}
	}
	code = strings.ToUpper(strings.TrimSpace(code))
	if code != "" {
		rows, _ := db.List("coupons", map[string]any{"code": code}, 1, 0)
		if len(rows) == 0 {
			return nil, msg(400, "İndirim kodu geçersiz."), false
		}
		c := rows[0]
		today := time.Now().Format("2006-01-02")
		if act, _ := c["active"].(bool); !act {
			return nil, msg(400, "Bu indirim kodu artık geçerli değil."), false
		}
		if f := dateOnly(c["valid_from"]); f != "" && today < f {
			return nil, msg(400, "Bu indirim kodu henüz başlamadı ("+f+")."), false
		}
		if t := dateOnly(c["valid_until"]); t != "" && today > t {
			return nil, msg(400, "Bu indirim kodunun süresi dolmuş."), false
		}
		if mx := num(c["max_uses"]); mx > 0 {
			if used, _ := db.Count("coupon_uses", map[string]any{"coupon_id": c["id"]}); float64(used) >= mx {
				return nil, msg(409, "Bu indirim kodunun kullanım hakkı doldu."), false
			}
		}
		total := q.base + q.addons
		if str(c["kind"]) == "sabit" {
			q.discount = num(c["value"])
		} else {
			q.discount = total * num(c["value"]) / 100
		}
		if q.discount > total {
			q.discount = total
		}
		q.discount = round2(q.discount)
		q.coupon = c
		if q.discount > 0 {
			q.items = append(q.items, map[string]any{"kind": "indirim", "description": "İndirim (" + code + ")", "amount": -q.discount})
		}
	}
	q.base, q.addons = round2(q.base), round2(q.addons)
	return q, Response{}, true
}

// claimCoupon: kullanım hakkını eşzamanlı güvenli biçimde ayırır (coupon_id+slot benzersiz).
func claimCoupon(db DB, c map[string]any, ref string) (any, bool) {
	mx := num(c["max_uses"])
	for try := 0; try < 8; try++ {
		n, _ := db.Count("coupon_uses", map[string]any{"coupon_id": c["id"]})
		if mx > 0 && float64(n) >= mx {
			return nil, false
		}
		row, err := db.Insert("coupon_uses", map[string]any{"coupon_id": c["id"], "slot": n + 1, "order_ref": ref})
		if err == nil {
			_, _ = db.Update("coupons", c["id"], map[string]any{"used_count": n + 1})
			return row["id"], true
		}
		if !isDup(err) {
			return nil, false
		}
	}
	return nil, false
}

func releaseCoupon(db DB, c map[string]any, useID any) {
	if useID == nil {
		return
	}
	_, _ = db.Remove("coupon_uses", useID)
	n, _ := db.Count("coupon_uses", map[string]any{"coupon_id": c["id"]})
	_, _ = db.Update("coupons", c["id"], map[string]any{"used_count": n})
}

// billingInfo: fatura bilgilerini denetler (bireysel: T.C. kimlik no, kurumsal: vergi no).
func billingInfo(b map[string]any) (map[string]any, string) {
	t := str(b["bill_type"])
	name, office, no, addr := str(b["bill_name"]), str(b["bill_tax_office"]), strings.ReplaceAll(str(b["bill_tax_no"]), " ", ""), str(b["bill_address"])
	if t != "bireysel" && t != "kurumsal" {
		return nil, "Fatura türünü seçin (bireysel veya kurumsal)."
	}
	if n := len([]rune(name)); n < 3 || n > 120 {
		return nil, "Fatura adı veya unvanı en az 3 karakter olmalı."
	}
	want := 11
	label := "T.C. kimlik numarası 11 haneli olmalı."
	if t == "kurumsal" {
		want = 10
		label = "Vergi numarası 10 haneli olmalı."
		if n := len([]rune(office)); n < 2 || n > 80 {
			return nil, "Vergi dairesini yazın."
		}
	} else {
		office = ""
	}
	if len(no) != want || strings.Trim(no, "0123456789") != "" {
		return nil, label
	}
	if n := len([]rune(addr)); n < 10 || n > 300 {
		return nil, "Fatura adresi en az 10 karakter olmalı."
	}
	return map[string]any{"bill_type": t, "bill_name": name, "bill_tax_office": office, "bill_tax_no": no, "bill_address": addr}, ""
}

func moduleOff(db DB, kind string) (string, bool) {
	rows, _ := db.List("modules", map[string]any{"kind": kind}, 1, 0)
	if len(rows) == 0 {
		return kind, false
	}
	en, _ := rows[0]["enabled"].(bool)
	return str(rows[0]["name"]), !en
}

func Handle(req Request, db DB) Response {
	if req.Method == "GET" {
		rows, _ := db.ListBy("addons", map[string]any{"active": true}, "id", 100, 0)
		out := []map[string]any{}
		for _, a := range rows {
			out = append(out, map[string]any{"id": a["id"], "name": a["name"], "description": a["description"], "price_monthly": a["price_monthly"], "price_yearly": a["price_yearly"]})
		}
		return Response{Status: 200, Body: map[string]any{"addons": out}}
	}
	if req.Method != "POST" {
		return msg(405, "Bu yöntem desteklenmiyor.")
	}
	u, _ := db.User()
	if u == nil {
		return msg(401, "Sipariş için giriş yapmanız gerekiyor.")
	}
	b, _ := req.Body.(map[string]any)
	pid := int64(num(b["product_id"]))
	domain := strings.ToLower(str(b["domain"]))
	domain = strings.TrimPrefix(strings.TrimPrefix(domain, "https://"), "http://")
	domain = strings.TrimPrefix(strings.TrimSuffix(domain, "/"), "www.")
	cycle := str(b["cycle"])
	if cycle != "aylik" && cycle != "yillik" {
		return msg(400, "Ödeme döngüsü aylık veya yıllık olmalı.")
	}
	if !domainRe.MatchString(domain) {
		return msg(400, "Geçerli bir alan adı yazın (örn. ornekfirma.com).")
	}
	if pid <= 0 {
		return msg(400, "Paket seçin.")
	}
	p, _ := db.Get("products", pid)
	active, _ := p["active"].(bool)
	if p == nil || !active {
		return msg(400, "Paket bulunamadı veya satışta değil.")
	}
	if nm, off := moduleOff(db, str(p["panel"])); off {
		return msg(400, "Bu paket şu an satışa kapalı ("+nm+" modülü devre dışı).")
	}
	if c := str(p["category"]); c == "reseller" && str(p["panel"]) != "cpanel" && str(p["panel_plan"]) == "" {
		return msg(400, "Bu reseller paketi şu an sipariş alamıyor.")
	}
	q, qr, qok := calcQuote(db, p, cycle, domain, b["addons"], str(b["coupon"]))
	if !qok {
		return qr
	}
	amount := q.base
	net := round2(q.base + q.addons - q.discount)
	if pv, _ := b["preview"].(bool); pv {
		rate := taxRate(db)
		tax := round2(net * rate / 100)
		code := ""
		if q.coupon != nil {
			code = str(q.coupon["code"])
		}
		return Response{Status: 200, Body: map[string]any{"quote": map[string]any{"items": q.items, "base": q.base, "addons_total": q.addons, "discount": q.discount, "subtotal": net, "tax_rate": rate, "tax": tax, "total": round2(net + tax), "coupon": code}}}
	}

	email := strings.ToLower(str(b["contact_email"]))
	if !emailRe.MatchString(email) || len(email) > 120 {
		return msg(400, "Sipariş takibi için geçerli bir e-posta adresi yazın.")
	}
	bill, berr := billingInfo(b)
	if berr != "" {
		return msg(400, berr)
	}
	data := map[string]any{
		"user_id": u["id"], "product_id": pid, "domain": domain, "cycle": cycle,
		"amount": amount, "status": "beklemede", "next_due": time.Now().Format("2006-01-02"),
	}
	servers, _ := db.List("servers", map[string]any{"panel": p["panel"], "active": true}, 100, 0)
	if len(servers) > 0 {
		found := false
		bestFree := 0.0
		ids := []any{}
		for _, s := range servers {
			ids = append(ids, s["id"])
		}
		used, _ := db.List("services", map[string]any{"server_id": ids, "status": []any{"beklemede", "aktif", "askida"}}, 1000, 0)
		tally := map[string]int{}
		for _, s := range used {
			tally[fmt.Sprint(s["server_id"])]++
		}
		for _, s := range servers {
			free := num(s["max_accounts"]) - float64(tally[fmt.Sprint(s["id"])])
			if free > 0 && free > bestFree {
				bestFree = free
				data["server_id"] = s["id"]
				found = true
			}
		}
		if !found {
			return msg(409, "Bu paket için sunucu kapasitesi doldu; lütfen daha sonra tekrar deneyin veya destek ile iletişime geçin.")
		}
	}
	svc, err := db.Insert("services", data)
	if err != nil {
		if isDup(err) {
			return msg(409, "Bu alan adı için zaten açık bir hizmet var.")
		}
		return msg(500, "Sipariş kaydedilemedi.")
	}
	var useID any
	code := ""
	if q.coupon != nil {
		code = str(q.coupon["code"])
		id, ok := claimCoupon(db, q.coupon, domain)
		if !ok {
			_, _ = db.Remove("services", svc["id"])
			return msg(409, "Bu indirim kodunun kullanım hakkı doldu.")
		}
		useID = id
	}
	inv, err := addInvoice(db, map[string]any{
		"user_id": u["id"], "service_id": svc["id"],
		"status": "odenmedi", "due_date": time.Now().Format("2006-01-02"),
	}, net)
	if err != nil {
		if q.coupon != nil {
			releaseCoupon(db, q.coupon, useID)
		}
		_, _ = db.Remove("services", svc["id"])
		return msg(500, "Fatura oluşturulamadı, destek ile iletişime geçin.")
	}
	_, _ = db.Update("invoices", inv["id"], bill)
	for _, it := range q.items {
		it["invoice_id"] = inv["id"]
		_, _ = db.Insert("invoice_items", it)
	}
	for _, ar := range q.addonRows {
		ar["service_id"] = svc["id"]
		_, _ = db.Insert("service_addons", ar)
	}
	ord := map[string]any{
		"user_id": u["id"], "product_id": pid, "service_id": svc["id"], "invoice_id": inv["id"],
		"status": "beklemede", "cycle": cycle, "domain": domain,
		"subtotal": round2(q.base + q.addons), "discount": q.discount, "total": inv["amount"],
		"coupon_code": code, "addons_total": q.addons, "contact_email": email,
	}
	var order map[string]any
	for try := 0; try < 5; try++ {
		ord["tracking_code"] = randCode(8)
		o, oerr := db.Insert("orders", ord)
		if oerr == nil {
			order = o
			break
		}
		if !isDup(oerr) {
			break
		}
	}
	bank := map[string]any{}
	brows, _ := db.List("settings", map[string]any{"key": []any{"bank_name", "bank_holder", "bank_iban", "bank_note"}}, 20, 0)
	for _, r := range brows {
		bank[str(r["key"])] = str(r["value"])
	}
	summary := map[string]any{
		"product": p["name"], "panel": p["panel"], "cycle": cycle, "domain": domain, "items": q.items,
		"subtotal": inv["subtotal"], "discount": q.discount, "tax_rate": inv["tax_rate"], "tax": inv["tax_amount"], "total": inv["amount"],
		"invoice_number": inv["number"], "due_date": inv["due_date"], "email": email,
	}
	if order != nil {
		summary["tracking_code"] = order["tracking_code"]
	}
	return Response{Status: 201, Body: map[string]any{"service": svc, "invoice": inv, "order": order, "summary": summary, "bank": bank}}
}
