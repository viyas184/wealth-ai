"""Finfluencer Lab endpoints: YouTube transcript extraction & Reality Check audits."""

from __future__ import annotations

import hashlib
import json
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import FinfluencerAudit, get_db
from app.schemas import ClaimRealityCheck, FinfluencerAuditOut, YouTubeAnalyzeRequest
from app.services.transcript_analyzer import (
    analyze_finfluencer_transcript,
    extract_youtube_video_id,
    fetch_youtube_oembed_metadata,
    fetch_youtube_transcript,
)

router = APIRouter(prefix="/youtube", tags=["Finfluencer Lab"])


def _serialize_audit(row: FinfluencerAudit) -> FinfluencerAuditOut:
    claims_raw = json.loads(row.claims_json or "[]")
    claims = [ClaimRealityCheck.model_validate(c) for c in claims_raw]
    return FinfluencerAuditOut(
        id=row.id,
        video_id=row.video_id,
        youtube_url=row.youtube_url,
        title=row.title,
        channel_name=row.channel_name,
        transcript_excerpt=row.transcript_excerpt,
        language=row.language,
        credibility_score=row.credibility_score,
        hype_score=row.hype_score,
        verdict=row.verdict,
        sebi_compliance_note=row.sebi_compliance_note,
        summary=row.summary,
        red_flags=json.loads(row.red_flags_json or "[]"),
        claims=claims,
        takeaways=json.loads(row.takeaways_json or "[]"),
        ai_powered=row.ai_powered,
        created_at=row.created_at,
    )


@router.post("/analyze", response_model=FinfluencerAuditOut, status_code=status.HTTP_201_CREATED)
def analyze_youtube_video(payload: YouTubeAnalyzeRequest, db: Session = Depends(get_db)):
    url = (payload.youtube_url or "").strip()
    manual_text = (payload.manual_transcript or "").strip()

    if not url and not manual_text:
        raise HTTPException(
            status_code=400,
            detail="Please provide a YouTube URL or paste a video transcript to audit.",
        )

    video_id = ""
    language = "en"
    title = (payload.title or "").strip()
    channel_name = (payload.channel_name or "").strip()

    if manual_text:
        transcript = manual_text
        if url:
            video_id = extract_youtube_video_id(url) or hashlib.md5(url.encode()).hexdigest()[:11]
            if not title or not channel_name:
                o_title, o_channel = fetch_youtube_oembed_metadata(url)
                title = title or o_title
                channel_name = channel_name or o_channel
        else:
            video_id = f"manual-{hashlib.md5(manual_text[:200].encode()).hexdigest()[:8]}"
            url = "manual://transcript"
            title = title or "Pasted Finfluencer Transcript"
            channel_name = channel_name or "Manual Submission"
    else:
        extracted_id = extract_youtube_video_id(url)
        if not extracted_id:
            raise HTTPException(
                status_code=400,
                detail="Invalid YouTube URL. Supported formats: youtube.com/watch?v=..., youtu.be/..., youtube.com/shorts/...",
            )
        video_id = extracted_id
        canonical_url = f"https://www.youtube.com/watch?v={video_id}"
        url = canonical_url
        o_title, o_channel = fetch_youtube_oembed_metadata(canonical_url)
        title = title or o_title
        channel_name = channel_name or o_channel
        try:
            transcript, language = fetch_youtube_transcript(video_id)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=422,
                detail=f"Unable to fetch YouTube captions ({exc}). Try pasting the transcript manually.",
            ) from exc

    if len(transcript) < 30:
        raise HTTPException(
            status_code=400,
            detail="Transcript is too short to audit meaningfully (minimum 30 characters).",
        )

    audit_result, ai_powered = analyze_finfluencer_transcript(
        transcript=transcript,
        title=title,
        channel_name=channel_name,
    )

    row = FinfluencerAudit(
        video_id=video_id,
        youtube_url=url,
        title=title,
        channel_name=channel_name,
        transcript_excerpt=transcript[:500] + ("..." if len(transcript) > 500 else ""),
        language=language,
        credibility_score=audit_result.credibility_score,
        hype_score=audit_result.hype_score,
        verdict=audit_result.verdict,
        sebi_compliance_note=audit_result.sebi_compliance_note,
        summary=audit_result.summary,
        red_flags_json=json.dumps(audit_result.red_flags),
        claims_json=json.dumps([c.model_dump() for c in audit_result.claims]),
        takeaways_json=json.dumps(audit_result.takeaways),
        ai_powered=ai_powered,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _serialize_audit(row)


@router.get("/history", response_model=List[FinfluencerAuditOut])
def list_audit_history(limit: int = 20, db: Session = Depends(get_db)):
    rows = (
        db.query(FinfluencerAudit)
        .order_by(FinfluencerAudit.created_at.desc())
        .limit(min(limit, 50))
        .all()
    )
    return [_serialize_audit(r) for r in rows]


@router.get("/{audit_id}", response_model=FinfluencerAuditOut)
def get_audit(audit_id: int, db: Session = Depends(get_db)):
    row = db.query(FinfluencerAudit).filter(FinfluencerAudit.id == audit_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Audit record not found")
    return _serialize_audit(row)


@router.delete("/{audit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_audit(audit_id: int, db: Session = Depends(get_db)):
    row = db.query(FinfluencerAudit).filter(FinfluencerAudit.id == audit_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Audit record not found")
    db.delete(row)
    db.commit()
    return None
