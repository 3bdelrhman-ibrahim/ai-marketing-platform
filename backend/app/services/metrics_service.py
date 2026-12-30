"""Campaign metric calculations. Every derived metric is None when its inputs are missing,
zero-denominator, or not comparable - the UI must show 'N/A', never a fabricated number."""
from sqlalchemy.orm import Session

from app.models import CampaignMetric

NUMERIC_FIELDS = [
    "impressions", "reach", "clicks", "spend", "conversions", "revenue",
    "likes", "comments", "shares", "saves",
]


def safe_div(a: float | None, b: float | None) -> float | None:
    if a is None or b is None or b == 0:
        return None
    return round(a / b, 4)


def compute_metrics(row: dict) -> dict:
    """ctr/cpc/cpm/cpa/roas/engagement_rate for one aggregated row (dict of sums or Nones)."""
    g = lambda k: row.get(k)
    ctr = safe_div((g("clicks") or 0) * 100, g("impressions")) if g("clicks") is not None else None
    engagement = None
    eng_sum = sum(g(k) or 0 for k in ("likes", "comments", "shares", "saves"))
    if any(g(k) is not None for k in ("likes", "comments", "shares", "saves")):
        denom = g("impressions") if g("impressions") is not None else g("reach")
        engagement = safe_div(eng_sum * 100, denom)
    return {
        "ctr": ctr,
        "cpc": safe_div(g("spend"), g("clicks")),
        "cpm": safe_div((g("spend") or 0) * 1000, g("impressions")) if g("spend") is not None else None,
        "cpa": safe_div(g("spend"), g("conversions")),
        "roas": safe_div(g("revenue"), g("spend")),
        "engagement_rate": engagement,
        "engagement_denominator": "impressions" if g("impressions") is not None else ("reach" if g("reach") is not None else None),
    }


_AGG = {f: (lambda rows, f=f: sum(r[f] for r in rows if r[f] is not None) if any(r[f] is not None for r in rows) else None) for f in NUMERIC_FIELDS}


def query_rows(db: Session, workspace_id: int, platform: str | None, campaign: str | None, date_from: str | None, date_to: str | None) -> list[dict]:
    q = db.query(CampaignMetric).filter(CampaignMetric.workspace_id == workspace_id)
    if platform:
        q = q.filter(CampaignMetric.platform == platform)
    if campaign:
        q = q.filter(CampaignMetric.campaign.contains(campaign))
    if date_from:
        q = q.filter(CampaignMetric.date >= date_from)
    if date_to:
        q = q.filter(CampaignMetric.date <= date_to)
    q = q.order_by(CampaignMetric.date.desc()).limit(20000)
    return [
        {
            "id": r.id, "date": r.date, "platform": r.platform, "campaign": r.campaign,
            "ad_set": r.ad_set, "ad": r.ad, "source": r.source, "is_demo": r.is_demo,
            **{f: getattr(r, f) for f in NUMERIC_FIELDS},
        }
        for r in q.all()
    ]


def aggregate(rows: list[dict], keys: tuple[str, ...]) -> list[dict]:
    groups: dict[tuple, list[dict]] = {}
    for r in rows:
        groups.setdefault(tuple(str(r.get(k) or "") for k in keys), []).append(r)
    out = []
    for key, grp in sorted(groups.items()):
        agg = {"rows": len(grp)}
        agg.update({k: v for k, v in zip(keys, key)})
        for f in NUMERIC_FIELDS:
            vals = [g[f] for g in grp if g[f] is not None]
            agg[f] = sum(vals) if vals else None
        agg.update(compute_metrics(agg))
        out.append(agg)
    return out


def summarize(rows: list[dict]) -> dict:
    total = {"rows": len(rows)}
    for f in NUMERIC_FIELDS:
        vals = [r[f] for r in rows if r[f] is not None]
        total[f] = sum(vals) if vals else None
    total.update(compute_metrics(total))
    total["missing_fields"] = [f for f in ("impressions", "clicks", "spend", "conversions", "revenue") if total[f] is None]
    return total


def metrics_block_for_ai(summary: dict, by_campaign: list[dict], currency: str) -> str:
    def fmt(v):
        return f"{v:,.2f}" if isinstance(v, float) else ("N/A" if v is None else f"{v:,}")

    lines = [f"OVERALL: spend={fmt(summary.get('spend'))} {currency}, impressions={fmt(summary.get('impressions'))}, "
             f"clicks={fmt(summary.get('clicks'))}, conversions={fmt(summary.get('conversions'))}, revenue={fmt(summary.get('revenue'))}, "
             f"CTR%={fmt(summary.get('ctr'))}, CPC={fmt(summary.get('cpc'))}, CPM={fmt(summary.get('cpm'))}, "
             f"CPA={fmt(summary.get('cpa'))}, ROAS={fmt(summary.get('roas'))}",
             f"Missing fields in data: {', '.join(summary.get('missing_fields', [])) or 'none'}"]
    for c in by_campaign[:25]:
        lines.append(
            f"Campaign '{c.get('campaign', '')}' [{c.get('platform', '')}]: spend={fmt(c.get('spend'))}, "
            f"impr={fmt(c.get('impressions'))}, clicks={fmt(c.get('clicks'))}, conv={fmt(c.get('conversions'))}, "
            f"CTR%={fmt(c.get('ctr'))}, CPC={fmt(c.get('cpc'))}, CPA={fmt(c.get('cpa'))}, ROAS={fmt(c.get('roas'))} ({c.get('rows')} rows)"
        )
    return "\n".join(lines)
