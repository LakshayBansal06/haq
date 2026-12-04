"""Second implementation of the claim rules, with exact fractions and a different structure, so the two can disagree."""
import json
import sys
from fractions import Fraction as F
from math import floor


def half_up(x):
    return floor(x + F(1, 2))


def share(amount, percent):
    return half_up(F(amount) * F(str(percent)) / 100)


def per_day(limit, si):
    if limit is None:
        return None
    options = []
    if limit["pctSI"] is not None:
        options.append(share(si, limit["pctSI"]))
    if limit["cap"] is not None:
        options.append(limit["cap"])
    return min(options)


def excluded(p, s, f):
    w, accident, months = p["waiting"], s["condition"] == "accident", s["monthsCovered"]
    first = not accident and months * 30 < w["initialDays"]
    ped = f["ped"] and months < w["pedMonths"]
    need = w["specific"].get(s["condition"])
    listed = need is not None and months < need and not (accident and w["specificAccidentExempt"])
    return first or ped or listed


def family(p, s, f, r):
    items = s["items"]
    get = lambda k: items.get(k, 0)
    bill = s["roomRate"] * s["roomDays"] + s["icuRate"] * s["icuDays"] + sum(items.values())
    if excluded(p, s, f):
        return bill
    room_limit, icu_limit, pr = per_day(p["room"], s["sumInsured"]), per_day(p["icu"], s["sumInsured"]), p["proportionate"]

    q = F(1)
    if pr and (f["differentialBilling"] or not pr["differentialExempt"]):
        parts = []
        if s["roomDays"]:
            paid = s["roomRate"] * s["roomDays"] + (get("nursing") if r["ratioBasis"] == "roomAndNursing" else 0)
            over = room_limit is not None and paid > room_limit * s["roomDays"]
            parts.append((F(room_limit * s["roomDays"], paid) if over else F(1), s["roomDays"]))
        if s["icuDays"]:
            over = pr["icuTriggers"] and icu_limit is not None and s["icuRate"] > icu_limit
            parts.append((F(icu_limit, s["icuRate"]) if over else F(1), s["icuDays"]))
        if parts:
            q = min(x for x, _ in parts) if r["mixedStay"] == "lower" else sum(x * d for x, d in parts) / sum(d for _, d in parts)

    room = s["roomRate"] * s["roomDays"] + get("nursing")
    if room_limit is not None and s["roomDays"]:
        room = min(room, room_limit * s["roomDays"])
    icu = s["icuRate"] * s["icuDays"]
    if icu_limit is not None:
        icu = min(icu, icu_limit * s["icuDays"])

    reduced = {"doctor", "ot", "other"}
    if pr and pr["scope"] == "allExceptMedicines":
        reduced |= {"implants", "diagnostics"}
        if r["consumables"] == "separate":
            reduced.add("consumables")
    total = room + icu + get("medicines")
    for k in ("doctor", "ot", "other", "implants", "diagnostics", "consumables"):
        total += half_up(get(k) * q) if pr and k in reduced else get(k)

    ambulance = get("ambulance")
    if p["ambulance"]:
        if p["ambulance"]["cap"] is not None:
            ambulance = min(ambulance, p["ambulance"]["cap"])
        if p["ambulance"]["pctSI"] is not None:
            ambulance = min(ambulance, share(s["sumInsured"], p["ambulance"]["pctSI"]))
    total += ambulance + (0 if p["nonMedical"] else get("nonMedical"))

    sub = p["cataract"] if s["condition"] == "cataract" else None
    if sub:
        total = min(total, share(s["sumInsured"], sub["pctSI"]), sub["cap"])
    rates = [p["copay"]["pct"]] if p["copay"] else []
    z = p["zoneCopay"]
    if z and not (z["skipAccident"] and s["condition"] == "accident") and not (z["skipSublimit"] and sub):
        rates += [o["pct"] for o in z["options"] if o["id"] == f["zone"]]
    if p["nonNetworkCopay"] and not f["inNetwork"]:
        rates.append(p["nonNetworkCopay"]["pct"])
    left = max(0, s["sumInsured"] + s["bonus"] - s["used"])
    if r["copayOrder"] == "capFirst":
        total = min(total, left)
    total -= sum(share(total, x) for x in rates)
    return bill - max(0, min(total, left))


data = json.load(sys.stdin)
policies = {p["id"]: p for p in data["policies"]}
print(json.dumps([family(policies[c["p"]], c["s"], c["f"], c["r"]) for c in data["cases"]]))
