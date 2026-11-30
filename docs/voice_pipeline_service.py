"""AwaazIQ Multilingual Voice-to-Text Pipeline (Python + FastAPI + Whisper).

Supports Telugu (te) and Hindi (hi) audio transcription into structured
agricultural text payloads ready for the Voice Context Graph.
"""

from __future__ import annotations

import os
import tempfile
from pathlib import Path
from typing import Literal, Optional

import whisper
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

app = FastAPI(title="AwaazIQ Voice-to-Text Service", version="1.0.0")

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".m4a", ".ogg", ".webm"}
SUPPORTED_LANGUAGES = {"te", "hi", "ta", "kn", "mr", "en"}
MAX_UPLOAD_BYTES = 25 * 1024 * 1024

# Load Whisper multilingual model once at startup ("medium" or "large-v3" for Telugu/Hindi)
MODEL_NAME = os.getenv("WHISPER_MODEL_SIZE", "medium")
whisper_model = whisper.load_model(MODEL_NAME)


class ExtractedEntity(BaseModel):
    entity_type: Literal["crop", "symptom", "location", "date", "rainfall", "quantity"]
    value: str
    original_phrase: str
    unit: Optional[str] = None
    confidence: float = Field(ge=0.0, le=1.0)


class StructuredVoiceResponse(BaseModel):
    farmer_id: str
    language_detected: str
    transcript_original: str
    duration_seconds: float
    segments: list[dict]
    structured_entities: list[ExtractedEntity]


def extract_agricultural_entities(transcript: str, language: str) -> list[ExtractedEntity]:
    """Placeholder interface for LLM / rule-based extraction over the regional transcript.

    In production AwaazIQ, this delegates to Gemini (`gemini-4-hydrogen`) or a fine-tuned
    agronomy extractor with farmer-specific Voice Context Graph memory.
    """
    entities: list[ExtractedEntity] = []
    lowered = transcript.lower()

    if "వరి" in transcript or "paddy" in lowered or "धान" in transcript:
        entities.append(
            ExtractedEntity(
                entity_type="crop",
                value="Paddy",
                original_phrase="వరి" if "వరి" in transcript else "धान",
                confidence=0.92,
            )
        )
    if "కपास" in transcript or "cotton" in lowered:
        entities.append(
            ExtractedEntity(
                entity_type="crop",
                value="Cotton",
                original_phrase="कपास",
                confidence=0.91,
            )
        )
    return entities


@app.post("/api/v1/voice/transcribe", response_model=StructuredVoiceResponse)
async def transcribe_voice_message(
    audio: UploadFile = File(...),
    farmer_id: str = Form(...),
    language_hint: str = Form("te"),
    consent_granted: bool = Form(...),
) -> StructuredVoiceResponse:
    if not consent_granted:
        raise HTTPException(status_code=403, detail="Farmer consent is required before processing audio.")

    suffix = Path(audio.filename or "recording.webm").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported audio format: {suffix}")

    if language_hint not in SUPPORTED_LANGUAGES and language_hint != "auto":
        raise HTTPException(status_code=400, detail=f"Unsupported language code: {language_hint}")

    raw_bytes = await audio.read()
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Audio file exceeds 25 MB limit.")

    with tempfile.NamedTemporaryFile(suffix=suffix, delete=True) as tmp:
        tmp.write(raw_bytes)
        tmp.flush()

        transcribe_kwargs = {
            "task": "transcribe",  # Preserve original Telugu / Hindi script
            "fp16": False,
        }
        if language_hint != "auto":
            transcribe_kwargs["language"] = language_hint

        result = whisper_model.transcribe(tmp.name, **transcribe_kwargs)

    transcript = str(result.get("text", "")).strip()
    detected_lang = str(result.get("language", language_hint))
    segments = [
        {
            "start": round(float(seg["start"]), 2),
            "end": round(float(seg["end"]), 2),
            "text": str(seg["text"]).strip(),
        }
        for seg in result.get("segments", [])
    ]
    duration = float(segments[-1]["end"]) if segments else 0.0

    entities = extract_agricultural_entities(transcript, detected_lang)

    return StructuredVoiceResponse(
        farmer_id=farmer_id,
        language_detected=detected_lang,
        transcript_original=transcript,
        duration_seconds=duration,
        segments=segments,
        structured_entities=entities,
    )
