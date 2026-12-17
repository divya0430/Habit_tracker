"""End-to-end smoke test against a RUNNING stack (standard library only).

    python scripts/e2e_smoke.py http://127.0.0.1:5173/api      # through the Vite dev proxy
    python scripts/e2e_smoke.py http://127.0.0.1:8000/api      # straight to Django

Registers a throw-away user, exercises every feature and compares results with values computed
independently here. Exits non-zero on the first mismatch.
"""
import json
import sys
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000/api").rstrip("/")
TZ = "Asia/Kolkata"
checks = 0


def call(method, path, body=None, token=None, expect=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Token {token}")
    try:
        with urllib.request.urlopen(req) as res:
            status, raw = res.status, res.read()
    except urllib.error.HTTPError as err:
        status, raw = err.code, err.read()
    data = json.loads(raw) if raw else None
    if expect is not None and status != expect:
        sys.exit(f"FAIL {method} {path}: expected {expect}, got {status}: {data}")
    return status, data


def check(label, actual, expected):
    global checks
    checks += 1
    if actual != expected:
        sys.exit(f"FAIL {label}: expected {expected!r}, got {actual!r}")
    print(f"  ok  {label}: {actual!r}")


today = datetime.now(ZoneInfo(TZ)).date()
d = lambda n: today - timedelta(days=n)
suffix = uuid.uuid4().hex[:8]

print("1. connectivity + auth")
check("health", call("GET", "/health/", expect=200)[1], {"status": "ok"})
check("unauthenticated is rejected", call("GET", "/habits/")[0], 401)
_, reg = call("POST", "/auth/register/", {"username": f"e2e_{suffix}", "email": f"e2e_{suffix}@example.com", "password": "Sm0ke-test-pass!", "first_name": "Ravi", "timezone": TZ}, expect=201)
tok = reg["token"]
check("timezone stored", reg["user"]["timezone"], TZ)
_, login = call("POST", "/auth/login/", {"username": f"e2e_{suffix}", "password": "Sm0ke-test-pass!"}, expect=200)
check("login returns token", bool(login["token"]), True)

print("2. habits CRUD")
_, read = call("POST", "/habits/", {"name": "Read", "category": "reading", "frequency": "daily", "start_date": str(d(9)), "reminder_time": "07:30"}, tok, 201)
_, run = call("POST", "/habits/", {"name": "Run", "category": "fitness", "frequency": "weekdays", "weekdays": [0, 2, 4], "weekly_target": 3, "start_date": str(d(9))}, tok, 201)
check("run weekly_target", run["weekly_target"], 3)
call("POST", "/habits/", {"name": "read"}, tok, 400)
_, edited = call("PATCH", f"/habits/{run['id']}/", {"description": "Easy pace"}, tok, 200)
check("edit persisted", edited["description"], "Easy pace")
_, temp = call("POST", "/habits/", {"name": "Temp"}, tok, 201)
call("DELETE", f"/habits/{temp['id']}/", None, tok, 204)
check("deleted habit hidden", sorted(h["name"] for h in call("GET", "/habits/", None, tok)[1]), ["Read", "Run"])

print("3. completion, skip days, streaks")
call("POST", "/skips/", {"date": str(d(5)), "reason": "Rest"}, tok, 201)      # global rest day
call("POST", "/skips/", {"date": str(d(5))}, tok, 400)                        # duplicate refused
read_days = [d(n) for n in (9, 8, 7, 6, 4, 3, 2, 1, 0)]
for day in read_days:
    call("POST", f"/habits/{read['id']}/complete/", {"date": str(day)}, tok)
call("POST", f"/habits/{read['id']}/complete/", {"date": str(d(0))}, tok, 200)  # idempotent
call("POST", f"/habits/{read['id']}/complete/", {"date": str(d(-1))}, tok, 400)  # future refused
_, streaks = call("GET", "/streaks/", None, tok, 200)
check("overall streak (9 days, rest day bridged, not counted)", (streaks["overall"]["current"], streaks["overall"]["longest"]), (9, 9))
check("completions", streaks["overall"]["total_completions"], 9)
by = {h["name"]: h for h in streaks["habits"]}
check("Read habit streak", (by["Read"]["current"], by["Read"]["longest"]), (9, 9))
run_sched = [d(n) for n in range(10) if d(n).weekday() in (0, 2, 4) and d(n) != d(5)]
print(f"     (Run scheduled on {len(run_sched)} non-rest days in the window; none completed)")
check("Run (never completed) streak", (by["Run"]["current"], by["Run"]["longest"]), (0, 0))

print("4. dashboard")
_, dash = call("GET", "/dashboard/", None, tok, 200)
check("dashboard date is user-local today", dash["date"], str(today))
check("overall streak on dashboard", dash["streaks"]["current"], 9)
read_today = next(h for h in dash["today"]["habits"] if h["name"] == "Read")
check("Read completed today", read_today["completed"], True)
check("recent activity populated", len(dash["recent_activity"]) > 0, True)

print("5. calendar")
_, cal = call("GET", f"/calendar/?year={today.year}", None, tok, 200)
in_year = [x for x in read_days if x.year == today.year]
check("active days", cal["summary"]["active_days"], len(in_year))
check("total completions", cal["summary"]["total_completions"], len(in_year))
cells = {x["date"]: x for x in cal["days"]}
check("rest day marked as skipped", cells[str(d(5))]["skipped"], True)
check("completed day has count", cells[str(d(1))]["count"], 1)
_, hcal = call("GET", f"/calendar/?habit={read['id']}", None, tok, 200)
check("per-habit calendar", hcal["summary"]["total_completions"], len(in_year))

print("6. weekly goals")
_, goal = call("POST", "/goals/", {"title": "Read 4 days", "habit": read["id"], "target_count": 4}, tok, 201)
monday = today - timedelta(days=today.weekday())
expected = len([x for x in read_days if x >= monday])
_, goals = call("GET", "/goals/", None, tok, 200)
check("goal progress equals this week's completions", goals[0]["progress"]["completed"], expected)
check("goal achieved flag", goals[0]["progress"]["achieved"], expected >= 4)

print("7. analytics")
_, an = call("GET", "/analytics/?range=30", None, tok, 200)
read_row = next(h for h in an["habits"] if h["name"] == "Read")
check("Read: 9 completed of 9 expected (rest day excluded)", (read_row["completed"], read_row["scheduled"]), (9, 9))
total_sched = 9 + len(run_sched)
check("overall percent", an["overall"]["percent"], round(9 / total_sched * 100))
check("series lengths", (len(an["daily"]), len(an["weekly"]), len(an["monthly"])), (30, 12, 6))

print("8. reminders")
_, rem = call("GET", "/reminders/", None, tok, 200)
check("reminder created from habit form", [(r["habit_name"], r["time"]) for r in rem], [("Read", "07:30:00")])
_, pend = call("GET", "/reminders/pending/", None, tok, 200)
check("completed habit is not pending", pend["results"], [])

print("9. privacy")
_, other = call("POST", "/auth/register/", {"username": f"spy_{suffix}", "email": f"spy_{suffix}@example.com", "password": "Sm0ke-test-pass!"}, expect=201)
spy = other["token"]
check("other user sees no habits", call("GET", "/habits/", None, spy)[1], [])
check("other user can't read my habit", call("GET", f"/habits/{read['id']}/", None, spy)[0], 404)
check("other user can't complete my habit", call("POST", f"/habits/{read['id']}/complete/", {}, spy)[0], 404)
check("other user's calendar is empty", call("GET", "/calendar/", None, spy)[1]["summary"]["total_completions"], 0)
check("other user can't see my goals", call("GET", "/goals/", None, spy)[1], [])

print("10. cleanup + logout")
call("POST", "/auth/logout/", None, tok, 204)
check("token revoked after logout", call("GET", "/habits/", None, tok)[0], 401)
print(f"\nALL {checks} CHECKS PASSED")
