"""Sustainability analytics from confirmed (completed) donations. Pure functions, no Firestore."""
from collections import defaultdict
from datetime import datetime, timedelta


def _months_back(now: datetime, n: int) -> list[str]:
    y, m, out = now.year, now.month, []
    for _ in range(n):
        out.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return out[::-1]


def aggregate(rows: list[dict], now: datetime, months: int = 12) -> dict:
    """rows: impact records (donor_id, ngo_id, recipient_role, kg, servings, category, city, month, created_at)."""
    cutoff = now - timedelta(days=90)
    kg = servings = 0.0
    donors, ngos, donors90, ngos90 = set(), set(), set(), set()
    by_month = defaultdict(lambda: {"kg": 0.0, "servings": 0, "donations": 0})
    by_cat = defaultdict(lambda: {"kg": 0.0, "servings": 0, "donations": 0})
    by_city = defaultdict(lambda: {"kg": 0.0, "servings": 0, "donations": 0})
    to_ngos = to_consumers = 0

    for r in rows:
        k, s = float(r.get("kg") or 0), int(r.get("servings") or 0)
        kg += k; servings += s
        recent = bool(r.get("created_at")) and r["created_at"] >= cutoff
        if r.get("donor_id"):
            donors.add(r["donor_id"]); recent and donors90.add(r["donor_id"])
        if r.get("recipient_role", "ngo") == "ngo":
            to_ngos += 1
            if r.get("ngo_id"):
                ngos.add(r["ngo_id"]); recent and ngos90.add(r["ngo_id"])
        else:
            to_consumers += 1
        for bucket, key in ((by_month, r.get("month") or "unknown"), (by_cat, r.get("category") or "other"), (by_city, r.get("city") or "Unknown")):
            bucket[key]["kg"] += k; bucket[key]["servings"] += s; bucket[key]["donations"] += 1

    r1 = lambda x: round(x, 1)
    monthly = [{"month": m, **{"kg": r1(by_month[m]["kg"]), "servings": by_month[m]["servings"], "donations": by_month[m]["donations"]}} for m in _months_back(now, months)]
    return {
        "totals": {"donations": len(rows), "kg_rescued": r1(kg), "servings": int(servings)},
        "active_donors": len(donors), "active_ngos": len(ngos), "active_donors_90d": len(donors90), "active_ngos_90d": len(ngos90),
        "donations_to_ngos": to_ngos, "sales_to_consumers": to_consumers,
        "monthly": monthly,
        "categories": sorted(({"category": c, "kg": r1(v["kg"]), "servings": v["servings"], "donations": v["donations"]} for c, v in by_cat.items()), key=lambda x: -x["kg"]),
        "locations": sorted(({"city": c, "kg": r1(v["kg"]), "servings": v["servings"], "donations": v["donations"]} for c, v in by_city.items()), key=lambda x: -x["kg"])[:10],
    }
