"""Metric calculations, missing-data handling, campaign CSV import flow."""
import io
import json

from app.services.metrics_service import compute_metrics, safe_div

CAMP_CSV = """date,platform,campaign,ad set,ad,impressions,clicks,spend,conversions,revenue
2026-10-01,facebook,CampA,AS1,Ad1,10000,300,60.0,10,500.0
2026-10-02,facebook,CampA,AS1,Ad2,0,0,20.0,0,
2026-10-03,instagram,CampB,AS2,Ad1,5000,50,,,
2026-10-04,instagram,CampB,AS2,Ad2,,,,
2026-13-45,facebook,BadDate,AS9,Ad9,100,1,1,0,0
"""


def test_safe_div_and_compute_metrics():
    assert safe_div(1, 0) is None
    assert safe_div(None, 5) is None
    assert safe_div(10, 4) == 2.5
    m = compute_metrics({"impressions": 10000, "clicks": 300, "spend": 60.0, "conversions": 10, "revenue": 500.0,
                         "likes": 100, "comments": 20, "shares": 5, "saves": 5, "reach": None})
    assert m["ctr"] == 3.0
    assert m["cpc"] == 0.2
    assert m["cpm"] == 6.0
    assert m["cpa"] == 6.0
    assert m["roas"] == round(500 / 60, 4)
    assert m["engagement_rate"] == 1.3
    assert m["engagement_denominator"] == "impressions"
    m2 = compute_metrics({"impressions": None, "clicks": None, "spend": None, "revenue": 100.0})
    assert m2["ctr"] is None and m2["cpc"] is None and m2["roas"] is None
    m3 = compute_metrics({"impressions": 0, "clicks": 0, "spend": 0.0, "conversions": 0})
    assert m3["ctr"] is None and m3["cpa"] is None and m3["cpm"] is None


def test_campaign_import_flow_and_api(client, auth_headers):
    headers, _ = auth_headers
    files = {"file": ("camp.csv", io.BytesIO(CAMP_CSV.encode()), "text/csv")}
    r = client.post("/api/campaigns/imports/preview", files=files, headers=headers)
    assert r.status_code == 200 and r.json()["row_count"] == 5

    mapping = {"date": "date", "platform": "platform", "campaign": "campaign", "ad_set": "ad set",
               "ad": "ad", "impressions": "impressions", "clicks": "clicks", "spend": "spend",
               "conversions": "conversions", "revenue": "revenue"}
    files = {"file": ("camp.csv", io.BytesIO(CAMP_CSV.encode()), "text/csv")}
    r = client.post("/api/campaigns/imports/commit", files=files, data={"body": json.dumps({"mapping": mapping})}, headers=headers)
    body = r.json()
    assert r.status_code == 200, r.text
    assert body["imported"] == 3, body
    assert len(body["invalid"]) == 2

    r = client.get("/api/campaigns/data", headers=headers)
    data = r.json()
    assert data["total_rows"] == 3
    s = data["summary"]
    assert s["impressions"] == 15000 and s["clicks"] == 350 and s["spend"] == 80.0
    assert s["ctr"] == round(350 / 15000 * 100, 4)
    assert "revenue" in s["missing_fields"] is False or isinstance(s.get("roas"), float)
    camp = next(c for c in data["by_campaign"] if c["campaign"] == "CampA")
    assert camp["roas"] == round(500 / 80, 4)
    assert camp["cpa"] == round(80 / 10, 4)

    r = client.get("/api/campaigns/imports", headers=headers)
    assert len(r.json()) == 1 and r.json()[0]["rows_invalid"] == 2

    r = client.get("/api/campaigns/export/csv", headers=headers)
    assert "CampA" in r.json()["content"]


def test_xlsx_import(client, auth_headers):
    import pandas as pd

    headers, _ = auth_headers
    df = pd.DataFrame({
        "Date": ["2026-10-01", "2026-10-02"], "Platform": ["facebook", "facebook"],
        "Campaign": ["X", "X"], "Impressions": [100, 200], "Clicks": [5, 7],
        "Spend": [10.0, 14.0], "Conversions": [1, 2], "Revenue": [30.0, 70.0],
    })
    buf = io.BytesIO()
    df.to_excel(buf, index=False)
    files = {"file": ("camp.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    r = client.post("/api/campaigns/imports/preview", files=files, headers=headers)
    assert r.status_code == 200 and r.json()["row_count"] == 2
    mapping = {"date": "Date", "platform": "Platform", "campaign": "Campaign", "impressions": "Impressions",
               "clicks": "Clicks", "spend": "Spend", "conversions": "Conversions", "revenue": "Revenue"}
    buf.seek(0)
    files = {"file": ("camp.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
    r = client.post("/api/campaigns/imports/commit", files=files, data={"body": json.dumps({"mapping": mapping})}, headers=headers)
    assert r.json()["imported"] == 2
