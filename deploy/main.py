import json
import os
from datetime import date, datetime, timezone
from typing import Literal, Optional

import requests
from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from groq import Groq
from pydantic import BaseModel, Field

SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "")
GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")

app = FastAPI(title="CEO-PULSE SOVEREIGN Enterprise API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def sb_headers(user_jwt: str) -> dict:
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise HTTPException(
            status_code=500,
            detail="SUPABASE_URL and SUPABASE_ANON_KEY environment variables are required.",
        )
    return {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": f"Bearer {user_jwt}",
        "Content-Type": "application/json",
        "Prefer": "return=representation",
    }


def extract_bearer(authorization: Optional[str]) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Supabase Bearer token.")
    return authorization[7:].strip()


def sb_request(method: str, path: str, user_jwt: str, payload: Optional[dict] = None, params: Optional[dict] = None):
    url = f"{SUPABASE_URL}/rest/v1/{path}"
    resp = requests.request(
        method=method,
        url=url,
        headers=sb_headers(user_jwt),
        json=payload,
        params=params,
        timeout=15,
    )
    if not resp.ok:
        raise HTTPException(status_code=resp.status_code, detail=f"Supabase RLS error: {resp.text}")
    return resp.json() if resp.text else None


def discover_groq_model(client: Groq) -> str:
    preferred = ["llama-3.3-70b-versatile", "llama-3.1-70b-versatile", "qwen-qwq-32b"]
    try:
        available = [m.id for m in (client.models.list().data or [])]
        for candidate in preferred:
            if candidate in available:
                return candidate
    except Exception:
        pass
    return "llama-3.3-70b-versatile"


class SnapshotPayload(BaseModel):
    org_id: str
    liquidity: float = Field(..., ge=0)
    monthly_revenue: float = Field(..., ge=0)
    net_profit: float
    burn_rate: float = Field(..., ge=0)
    recorded_date: Optional[str] = None
    currency: Optional[Literal["SAR", "USD", "EUR", "DZD"]] = None


class AdvisorPayload(BaseModel):
    org_id: str
    prompt: str = Field(..., min_length=2, max_length=2000)
    language: Literal["ar", "en"] = "en"


class CvParsePayload(BaseModel):
    org_id: str
    job_title: str = Field(..., min_length=2, max_length=120)
    cv_text: str = Field(..., min_length=10, max_length=15000)
    language: Literal["ar", "en"] = "en"


@app.get("/")
def health_check():
    return {
        "status": "operational",
        "service": "CEO-PULSE SOVEREIGN Enterprise",
        "supabase_rls": bool(SUPABASE_URL and SUPABASE_ANON_KEY),
        "groq_configured": bool(GROQ_API_KEY),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get("/api/snapshots")
def get_snapshots(org_id: Optional[str] = Query(default=None), authorization: Optional[str] = Header(default=None)):
    jwt = extract_bearer(authorization)
    orgs = sb_request("GET", "organizations", jwt, params={"select": "*", "order": "created_at.asc"})
    target_id = org_id or (orgs[0]["id"] if orgs else None)
    if not target_id:
        return {"organizations": [], "snapshots": [], "consultations": [], "candidates": []}

    snapshots = sb_request(
        "GET", "financial_snapshots", jwt, params={"select": "*", "org_id": f"eq.{target_id}", "order": "recorded_date.asc"}
    )
    consultations = sb_request(
        "GET", "ai_consultations", jwt, params={"select": "*", "org_id": f"eq.{target_id}", "order": "created_at.desc", "limit": "20"}
    )
    candidates = sb_request(
        "GET", "hr_candidates", jwt, params={"select": "*", "org_id": f"eq.{target_id}", "order": "created_at.desc", "limit": "30"}
    )
    return {
        "organizations": orgs,
        "snapshots": snapshots or [],
        "consultations": consultations or [],
        "candidates": candidates or [],
    }


@app.post("/api/snapshots")
def create_snapshot(payload: SnapshotPayload, authorization: Optional[str] = Header(default=None)):
    jwt = extract_bearer(authorization)
    if payload.currency:
        sb_request("PATCH", "organizations", jwt, payload={"currency": payload.currency}, params={"id": f"eq.{payload.org_id}"})

    created = sb_request(
        "POST",
        "financial_snapshots",
        jwt,
        payload={
            "org_id": payload.org_id,
            "liquidity": payload.liquidity,
            "monthly_revenue": payload.monthly_revenue,
            "net_profit": payload.net_profit,
            "burn_rate": payload.burn_rate,
            "recorded_date": payload.recorded_date or date.today().isoformat(),
        },
    )
    return {"snapshot": created[0]}


@app.post("/api/ai-advisor")
def ai_advisor(payload: AdvisorPayload, authorization: Optional[str] = Header(default=None)):
    jwt = extract_bearer(authorization)
    orgs = sb_request("GET", "organizations", jwt, params={"select": "*", "id": f"eq.{payload.org_id}"})
    snapshots = sb_request(
        "GET", "financial_snapshots", jwt, params={"select": "*", "org_id": f"eq.{payload.org_id}", "order": "recorded_date.desc", "limit": "6"}
    )
    if not orgs or not snapshots:
        raise HTTPException(status_code=404, detail="Organization financial snapshots not found.")

    org = orgs[0]
    if not org.get("is_active", True):
        raise HTTPException(status_code=403, detail="Organization subscription is suspended.")

    latest = snapshots[0]
    burn = float(latest.get("burn_rate") or 0)
    liquidity = float(latest.get("liquidity") or 0)
    runway = f"{(liquidity / burn):.1f}" if burn > 0 else "Unlimited"
    trend_summary = "; ".join(
        f"{s['recorded_date']}: Rev={s['monthly_revenue']:,.0f}, Burn={s['burn_rate']:,.0f}, Cash={s['liquidity']:,.0f}"
        for s in reversed(snapshots)
    )

    system_prompt = (
        f"You are the Executive Strategy Copilot for {org['name']} ({org['industry']}).\n"
        f"Latest ({org['currency']}): Liquidity={liquidity:,.0f}, Revenue={latest['monthly_revenue']:,.0f}, "
        f"NetProfit={latest['net_profit']:,.0f}, Burn={burn:,.0f}, Runway={runway} months.\n"
        f"Historical Trend: {trend_summary}\n"
        f"Respond in {'Arabic' if payload.language == 'ar' else 'English'} with exactly 3 numbered decisive actions."
    )

    directive = ""
    if GROQ_API_KEY:
        client = Groq(api_key=GROQ_API_KEY)
        completion = client.chat.completions.create(
            model=discover_groq_model(client),
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": payload.prompt},
            ],
            temperature=0.2,
        )
        directive = (completion.choices[0].message.content or "").strip()

    saved = sb_request(
        "POST",
        "ai_consultations",
        jwt,
        payload={"org_id": payload.org_id, "prompt": payload.prompt, "directive": directive},
    )
    return {"consultation": saved[0]}


@app.post("/api/parse-cv")
def parse_cv(payload: CvParsePayload, authorization: Optional[str] = Header(default=None)):
    jwt = extract_bearer(authorization)
    if not GROQ_API_KEY:
        raise HTTPException(status_code=500, detail="GROQ_API_KEY is required.")

    orgs = sb_request("GET", "organizations", jwt, params={"select": "*", "id": f"eq.{payload.org_id}"})
    org_name = orgs[0]["name"] if orgs else "Sovereign Enterprise"

    client = Groq(api_key=GROQ_API_KEY)
    completion = client.chat.completions.create(
        model=discover_groq_model(client),
        messages=[
            {
                "role": "system",
                "content": (
                    f"Evaluate candidate for {org_name}. Return strict JSON with keys: "
                    "candidate_name, match_score (0-100), summary (1 line), whatsapp_invite."
                ),
            },
            {"role": "user", "content": f"Role: {payload.job_title}\n\nCV:\n{payload.cv_text}"},
        ],
        response_format={"type": "json_object"},
        temperature=0.15,
    )
    parsed = json.loads(completion.choices[0].message.content or "{}")
    saved = sb_request(
        "POST",
        "hr_candidates",
        jwt,
        payload={
            "org_id": payload.org_id,
            "job_title": payload.job_title,
            "candidate_name": parsed.get("candidate_name", "Candidate"),
            "match_score": max(0, min(100, int(parsed.get("match_score", 0)))),
            "summary": parsed.get("summary", ""),
            "whatsapp_invite": parsed.get("whatsapp_invite", ""),
        },
    )
    return {"candidate": saved[0]}
