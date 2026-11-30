# AwaazIQ — Technical Specification

## 1. Multilingual Voice-to-Text & Structured Extraction Pipeline (Python + Whisper)

### Architecture Overview
```
Audio Upload (.wav/.mp3/.ogg/.webm)
  → FFmpeg 16 kHz Mono PCM Normalization
  → OpenAI Whisper (`large-v3` / `whisper-1`) with Telugu (`te`) & Hindi (`hi`) language preservation
  → Structured Agricultural Entity Extractor (Crop, Symptom, Location, Date, Rainfall, Quantity)
  → Voice Context Graph Persistence (PostgreSQL)
```

### Supported Regional Languages
- **Primary Pilot**: Telugu (`te`), Hindi (`hi`)
- **Expansion**: Tamil (`ta`), Kannada (`kn`), Marathi (`mr`)

### Endpoint Contract (`POST /api/v1/voice/transcribe`)
- **Input**: `multipart/form-data` with `audio` file, `farmer_id`, `language_hint` (`te` | `hi` | `auto`), and `consent_granted` (`true`)
- **Processing**:
  1. Validates explicit farmer consent and audio MIME type/size limit (`<= 25 MB`).
  2. Normalizes audio via `ffmpeg` to 16 kHz mono WAV.
  3. Runs Whisper (`large-v3` locally or OpenAI Whisper API) preserving native Telugu (`తెలుగు`) or Devanagari (`हिन्दी`) script.
  4. Extracts structured JSON fields (`crop`, `symptom`, `location`, `rainfall_mm`, `quantity`, `date`) with confidence scores and links to the Voice Context Graph.
- **Output**: JSON payload containing `transcript_original`, `language_detected`, `segments`, and `structured_entities`.

## 2. Voice Context Graph Schema (PostgreSQL)
See `docs/voice_context_graph_schema.sql` for the full relational-graph DDL supporting:
- Core entity tables: `crops`, `locations`, `symptoms`, `incident_dates`, `crop_incidents`
- Unified property-graph tables: `context_nodes` (`Crop`, `Location`, `Symptom`, `Date`, `Weather`, `Treatment`, `Incident`) and `context_edges` enforcing typed relationships including `reported_on`, `located_at`, and `related_to_previous_incident` for longitudinal historical tracking.
