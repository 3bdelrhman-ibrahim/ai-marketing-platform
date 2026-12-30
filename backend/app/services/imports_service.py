"""CSV/XLSX import pipeline: parse -> preview -> column mapping -> validation -> commit.
Used for both competitor posts and campaign metrics."""
import io
import math
from pathlib import Path

import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.models import CampaignImport, CampaignMetric, Competitor, CompetitorPost

COMPETITOR_FIELDS = {
    "platform": "str", "post_url": "str", "text": "str", "content_type": "str",
    "published_at": "date", "likes": "int", "comments": "int", "shares": "int", "views": "int",
    "media_url": "str", "evidence_url": "str",
}
CAMPAIGN_FIELDS = {
    "date": "date", "platform": "str", "campaign": "str", "ad_set": "str", "ad": "str",
    "impressions": "num", "reach": "num", "clicks": "num", "spend": "num",
    "conversions": "num", "revenue": "num", "likes": "num", "comments": "num",
    "shares": "num", "saves": "num",
}


def read_table(data: bytes, filename: str) -> pd.DataFrame:
    settings = get_settings()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise AppError("upload_too_large", f"File exceeds {settings.max_upload_mb} MB limit.")
    suffix = Path(filename).suffix.lower()
    try:
        if suffix in (".xlsx", ".xls"):
            df = pd.read_excel(io.BytesIO(data))
        elif suffix in (".csv", ".txt"):
            for enc in ("utf-8-sig", "utf-8", "cp1256"):
                try:
                    df = pd.read_csv(io.BytesIO(data), encoding=enc)
                    break
                except UnicodeDecodeError:
                    continue
            else:
                raise AppError("bad_encoding", "Could not decode file as UTF-8 or CP1256.")
        else:
            raise AppError("bad_format", "Only .csv, .txt and .xlsx files are accepted.")
    except AppError:
        raise
    except Exception as e:
        raise AppError("parse_failed", f"Could not parse file: {str(e)[:200]}")
    if df.empty:
        raise AppError("empty_file", "The uploaded file has no data rows.")
    if len(df) > get_settings().max_import_rows:
        raise AppError("too_many_rows", f"File has {len(df)} rows; limit is {get_settings().max_import_rows}.")
    df = df.fillna("")
    return df


def preview(df: pd.DataFrame) -> dict:
    return {
        "columns": list(df.columns),
        "row_count": int(len(df)),
        "sample": df.head(5).astype(str).to_dict(orient="records"),
    }


def _coerce(value, kind: str):
    s = str(value).strip() if value is not None else ""
    if s == "" or s.lower() in ("nan", "none", "null", "-"):
        return None
    if kind == "int":
        f = float(s.replace(",", ""))
        return int(f) if not math.isnan(f) else None
    if kind == "num":
        return float(s.replace(",", ""))
    if kind == "date":
        v = pd.to_datetime(s, errors="coerce", dayfirst=True)
        return None if pd.isna(v) else v.to_pydatetime()
    return s


def _mapped(df: pd.DataFrame, mapping: dict[str, str], fields: dict):
    """Yield (row_index, {field: coerced_value}) plus per-row error list."""
    for idx, row in df.iterrows():
        rec, errors = {}, []
        for field, kind in fields.items():
            col = mapping.get(field, "")
            if not col or col not in df.columns:
                rec[field] = None
                continue
            try:
                rec[field] = _coerce(row[col], kind)
            except (ValueError, TypeError):
                rec[field] = None
                errors.append(f"invalid {field}")
        yield int(idx), rec, errors


def validate_competitor_csv(df: pd.DataFrame, mapping: dict[str, str], competitor_id: int, db: Session, workspace_id: int) -> dict:
    rows = db.query(CompetitorPost.post_url, CompetitorPost.text, CompetitorPost.published_at).filter(
        CompetitorPost.workspace_id == workspace_id, CompetitorPost.competitor_id == competitor_id
    ).all()
    existing_urls = {p.post_url for p in rows if p.post_url}
    existing_texts = {
        ((p.text or "")[:100].strip(), p.published_at.date().isoformat() if p.published_at else "")
        for p in rows if not p.post_url
    }
    valid, invalid, dupes = [], [], 0
    for idx, rec, errors in _mapped(df, mapping, COMPETITOR_FIELDS):
        if not rec.get("text") and not rec.get("post_url"):
            errors.append("row has neither text nor post_url")
        if errors:
            invalid.append({"row": idx + 2, "errors": errors})
            continue
        url = rec.get("post_url") or ""
        text_key = ((rec.get("text") or "")[:100].strip(),
                    rec["published_at"].date().isoformat() if rec.get("published_at") else "")
        if url:
            if url in existing_urls:
                dupes += 1
                continue
            existing_urls.add(url)
        elif text_key:
            if text_key in existing_texts:
                dupes += 1
                continue
            existing_texts.add(text_key)
        valid.append(rec)
    return {"valid": valid, "invalid": invalid, "duplicates": dupes, "total": int(len(df))}


def commit_competitor_csv(db: Session, workspace_id: int, competitor_id: int, rows: list[dict], source_name: str) -> int:
    comp = db.query(Competitor).filter(Competitor.id == competitor_id, Competitor.workspace_id == workspace_id).first()
    if not comp:
        raise AppError("not_found", "Competitor not found", 404)
    from app.core.security import utcnow
    n = 0
    for rec in rows:
        db.add(CompetitorPost(
            workspace_id=workspace_id, competitor_id=competitor_id,
            platform=rec.get("platform") or "other", post_url=rec.get("post_url") or None,
            text=rec.get("text") or "", content_type=rec.get("content_type") or "post",
            published_at=rec.get("published_at"),
            likes=rec.get("likes"), comments=rec.get("comments"), shares=rec.get("shares"), views=rec.get("views"),
            media_url=rec.get("media_url") or "", evidence_url=rec.get("evidence_url") or "",
            source_method="csv_import", completeness="partial" if rec.get("likes") is None else "complete",
        ))
        n += 1
    comp.last_reviewed_at = utcnow()
    db.commit()
    return n


def validate_campaign_csv(df: pd.DataFrame, mapping: dict[str, str], db: Session, workspace_id: int) -> dict:
    valid, invalid, seen, dupes = [], [], set(), 0
    for idx, rec, errors in _mapped(df, mapping, CAMPAIGN_FIELDS):
        if not rec.get("date"):
            errors.append("missing/invalid date")
        has_any = any(
            rec.get(f) is not None
            for f in ("impressions", "reach", "clicks", "spend", "conversions", "revenue", "likes", "comments", "shares", "saves")
        )
        if not has_any:
            errors.append("no numeric metrics in row")
        if rec.get("spend") is not None and rec["spend"] < 0:
            errors.append("negative spend")
        if errors:
            invalid.append({"row": idx + 2, "errors": sorted(set(errors))})
            continue
        key = (rec.get("date").date().isoformat(), rec.get("platform") or "", rec.get("campaign") or "",
               rec.get("ad_set") or "", rec.get("ad") or "")
        if key in seen:
            dupes += 1
            continue
        seen.add(key)
        valid.append(rec)
    return {"valid": valid, "invalid": invalid, "duplicates": dupes, "total": int(len(df))}


def commit_campaign_csv(db: Session, workspace_id: int, user_id: int | None, rows: list[dict], report: dict, filename: str, file_path: str) -> CampaignImport:
    imp = CampaignImport(
        workspace_id=workspace_id, filename=filename[:300], file_path=file_path,
        rows_total=report["total"], rows_valid=len(rows), rows_invalid=len(report["invalid"]),
        duplicates=report["duplicates"], status="completed", created_by=user_id,
    )
    db.add(imp)
    db.flush()
    for rec in rows:
        db.add(CampaignMetric(
            workspace_id=workspace_id, import_id=imp.id,
            date=rec["date"].date().isoformat(), platform=rec.get("platform") or "unknown",
            campaign=rec.get("campaign") or "", ad_set=rec.get("ad_set") or "", ad=rec.get("ad") or "",
            impressions=rec.get("impressions"), reach=rec.get("reach"), clicks=rec.get("clicks"),
            spend=rec.get("spend"), conversions=rec.get("conversions"), revenue=rec.get("revenue"),
            likes=rec.get("likes"), comments=rec.get("comments"), shares=rec.get("shares"), saves=rec.get("saves"),
            source="imported",
        ))
    db.commit()
    return imp
