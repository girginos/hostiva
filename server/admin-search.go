package main

import (
	"fmt"
	"strings"
)

func str(v any) string { s, _ := v.(string); return strings.TrimSpace(s) }

func msg(s int, m string) Response { return Response{Status: s, Body: map[string]any{"error": m}} }

func Handle(req Request, db DB) Response {
	u, _ := db.User()
	if u == nil {
		return msg(401, "Oturum açmanız gerekiyor.")
	}
	if str(u["role"]) != "yonetici" {
		return msg(403, "Bu işlem için yetkiniz yok.")
	}
	if req.Method != "GET" {
		return msg(405, "Bu yöntem desteklenmiyor.")
	}
	q := strings.ToLower(strings.TrimSpace(req.Query["q"]))
	if len([]rune(q)) > 60 {
		q = string([]rune(q)[:60])
	}
	out := []map[string]any{}
	if len([]rune(q)) < 2 {
		return Response{Status: 200, Body: map[string]any{"results": out}}
	}
	has := func(vals ...any) bool {
		for _, v := range vals {
			if strings.Contains(strings.ToLower(fmt.Sprint(v)), q) {
				return true
			}
		}
		return false
	}
	add := func(kind, id, title, sub string) {
		out = append(out, map[string]any{"kind": kind, "id": id, "title": title, "sub": sub})
	}
	users, _ := db.Users()
	names := map[string]string{}
	for _, x := range users {
		n := str(x["name"])
		if n == "" {
			n = str(x["login"])
		}
		names[fmt.Sprint(x["id"])] = n
	}
	n := 0
	for _, x := range users {
		if str(x["role"]) == "yonetici" || n >= 6 {
			continue
		}
		if has(x["name"], x["login"]) {
			add("musteri", fmt.Sprint(x["id"]), names[fmt.Sprint(x["id"])], "@"+str(x["login"]))
			n++
		}
	}
	n = 0
	svcs, _ := db.ListBy("services", map[string]any{}, "-id", 1000, 0)
	for _, s := range svcs {
		if n >= 6 {
			break
		}
		if has(s["domain"], s["username"]) {
			add("hizmet", fmt.Sprint(s["id"]), str(s["domain"]), names[fmt.Sprint(s["user_id"])]+" · "+str(s["status"]))
			n++
		}
	}
	n = 0
	invs, _ := db.ListBy("invoices", map[string]any{}, "-id", 1000, 0)
	for _, i := range invs {
		if n >= 6 {
			break
		}
		if has(i["number"]) {
			add("fatura", fmt.Sprint(i["id"]), str(i["number"]), names[fmt.Sprint(i["user_id"])]+" · "+str(i["status"]))
			n++
		}
	}
	n = 0
	ords, _ := db.ListBy("orders", map[string]any{}, "-id", 1000, 0)
	for _, o := range ords {
		if n >= 6 {
			break
		}
		if has(o["tracking_code"], o["domain"], o["contact_email"]) {
			add("siparis", fmt.Sprint(o["id"]), str(o["tracking_code"]), str(o["domain"])+" · "+names[fmt.Sprint(o["user_id"])])
			n++
		}
	}
	n = 0
	tks, _ := db.ListBy("tickets", map[string]any{}, "-id", 1000, 0)
	for _, t := range tks {
		if n >= 6 {
			break
		}
		if has(t["subject"], t["user_name"]) {
			add("destek", fmt.Sprint(t["id"]), str(t["subject"]), str(t["user_name"])+" · "+str(t["status"]))
			n++
		}
	}
	return Response{Status: 200, Body: map[string]any{"results": out}}
}
