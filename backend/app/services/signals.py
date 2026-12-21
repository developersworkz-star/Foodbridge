"""Transparent 'review these' signals for admins. They are rules over recent activity, NOT accusations or proof."""
from collections import Counter, defaultdict
from datetime import datetime, timedelta

CANCEL_LISTINGS_7D, CANCEL_REQUESTS_7D, LISTING_BURST_24H = 5, 5, 15
OVERSIZED_SERVINGS, OVERSIZED_KG = 2000, 1000
SEVERITY_ORDER = {"high": 0, "medium": 1, "low": 2}


def compute(listings: list[dict], requests: list[dict], reports: list[dict], now: datetime) -> list[dict]:
    week, day = now - timedelta(days=7), now - timedelta(hours=24)
    out = []

    def add(type_, severity, uid, name, evidence, **extra):
        out.append({"type": type_, "severity": severity, "subject_id": uid, "subject_name": name, "evidence": evidence, **extra})

    cancelled = Counter(l["donor_id"] for l in listings if l["status"] == "cancelled" and l.get("created_at") and l["created_at"] >= week)
    names = {l["donor_id"]: l.get("donor_name") for l in listings}
    for uid, n in cancelled.items():
        if n >= CANCEL_LISTINGS_7D:
            add("frequent_listing_cancellations", "high" if n >= 2 * CANCEL_LISTINGS_7D else "medium", uid, names.get(uid), f"{n} listings cancelled in the last 7 days")

    burst = Counter(l["donor_id"] for l in listings if l.get("created_at") and l["created_at"] >= day)
    for uid, n in burst.items():
        if n >= LISTING_BURST_24H:
            add("listing_burst", "high" if n >= 2 * LISTING_BURST_24H else "medium", uid, names.get(uid), f"{n} listings created in 24 hours")

    rq_names = {r["requester_id"]: r.get("requester_name") for r in requests}
    rcancel = Counter(r["requester_id"] for r in requests if r["status"] == "cancelled" and r.get("created_at") and r["created_at"] >= week)
    for uid, n in rcancel.items():
        if n >= CANCEL_REQUESTS_7D:
            add("frequent_request_cancellations", "medium", uid, rq_names.get(uid), f"{n} requests cancelled in the last 7 days")

    by_target = defaultdict(set)
    for r in reports:
        if r["status"] == "open" and r.get("target_user_id"):
            by_target[r["target_user_id"]].add(r["reporter_id"])
    for uid, reporters in by_target.items():
        if len(reporters) >= 2:
            add("multiple_reports", "high" if len(reporters) >= 3 else "medium", uid, names.get(uid) or rq_names.get(uid), f"{len(reporters)} different people have open reports about this account")

    for l in listings:
        if l["status"] == "available" and (l["servings"] >= OVERSIZED_SERVINGS or l["quantity_kg"] >= OVERSIZED_KG):
            add("unusually_large_listing", "low", l["donor_id"], l.get("donor_name"), f"“{l['name']}”: {l['servings']} servings, {l['quantity_kg']} kg", listing_id=l["id"])

    out.sort(key=lambda s: (SEVERITY_ORDER[s["severity"]], s["type"]))
    return out
