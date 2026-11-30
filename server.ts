import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { db, initializeDatabase } from './server/db.ts';
import {
  answerFollowUpQuestion,
  computePilotMetrics,
  correctEntityAndRefresh,
  getBootstrapData,
  getConversations,
  getIncidents,
  processVoiceSubmission,
  regenerateIncidentReport,
} from './server/contextEngine.ts';
import { synthesizeRegionalSpeech } from './server/geminiService.ts';
import type { SupportedLanguageCode } from './src/types.ts';

initializeDatabase();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '25mb' }));

const VALID_LANGUAGES = new Set<SupportedLanguageCode>(['te', 'hi', 'ta', 'kn', 'mr', 'en']);

function sanitizeLanguage(lang: unknown): SupportedLanguageCode {
  if (typeof lang === 'string' && VALID_LANGUAGES.has(lang as SupportedLanguageCode)) {
    return lang as SupportedLanguageCode;
  }
  return 'te';
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, service: 'AwaazIQ', timestamp: new Date().toISOString() });
});

app.get('/api/bootstrap', (req: Request, res: Response) => {
  try {
    const activeFarmerId = typeof req.query.farmerId === 'string' ? req.query.farmerId : undefined;
    const payload = getBootstrapData(activeFarmerId);
    res.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load AwaazIQ workspace data.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/farmers', (req: Request, res: Response) => {
  try {
    const { name, village, mandal, district, state, primary_language, fpo_name, acreage, crops } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Farmer name is required.' });
      return;
    }

    const id = `farmer-${crypto.randomBytes(4).toString('hex')}`;
    const lang = sanitizeLanguage(primary_language);
    const now = new Date().toISOString();
    const cropList = Array.isArray(crops)
      ? crops.map((c) => String(c).trim()).filter(Boolean)
      : typeof crops === 'string'
        ? crops.split(',').map((c) => c.trim()).filter(Boolean)
        : ['Paddy'];

    db.prepare(
      `INSERT INTO farmers (id, name, village, mandal, district, state, primary_language, fpo_name, acreage, crops_json, consent_audio_storage, consent_expert_sharing, consent_updated_at, avatar_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name.trim(),
      typeof village === 'string' && village.trim() ? village.trim() : 'Tenali',
      typeof mandal === 'string' && mandal.trim() ? mandal.trim() : 'Tenali',
      typeof district === 'string' && district.trim() ? district.trim() : 'Guntur',
      typeof state === 'string' && state.trim() ? state.trim() : 'Andhra Pradesh',
      lang,
      typeof fpo_name === 'string' && fpo_name.trim() ? fpo_name.trim() : 'AP Rythu Mithra FPO',
      Math.max(0.2, Number(acreage) || 2.5),
      JSON.stringify(cropList.length > 0 ? cropList : ['Paddy']),
      1,
      1,
      now,
      '/src/assets/images/avatar_farmer_ramesh_1796056451249.jpg'
    );

    res.status(201).json(getBootstrapData(id));
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to enroll farmer.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/voice/process', async (req: Request, res: Response) => {
  try {
    const {
      farmerId,
      languageCode,
      audioBase64,
      audioMimeType,
      durationSec,
      transcriptText,
      consentConfirmed,
    } = req.body ?? {};

    if (typeof farmerId !== 'string' || !farmerId.trim()) {
      res.status(400).json({ error: 'farmerId is required.' });
      return;
    }

    const result = await processVoiceSubmission({
      farmerId: farmerId.trim(),
      languageCode: sanitizeLanguage(languageCode),
      audioBase64: typeof audioBase64 === 'string' ? audioBase64 : undefined,
      audioMimeType: typeof audioMimeType === 'string' ? audioMimeType : 'audio/webm',
      durationSec: typeof durationSec === 'number' ? durationSec : 18,
      transcriptText: typeof transcriptText === 'string' ? transcriptText : undefined,
      consentConfirmed: Boolean(consentConfirmed),
    });

    res.status(201).json({
      ...result,
      bootstrap: getBootstrapData(farmerId.trim()),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process voice message.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 400;
    res.status(status).json({ error: message });
  }
});

app.post('/api/voice/tts', async (req: Request, res: Response) => {
  try {
    const { text, languageCode } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech playback.' });
      return;
    }

    const base64Audio = await synthesizeRegionalSpeech(text.trim(), sanitizeLanguage(languageCode));
    res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to synthesize speech.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
    res.status(status).json({ error: message });
  }
});

app.patch('/api/entities/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { label, canonical_value, unit } = req.body ?? {};
    const updated = await correctEntityAndRefresh(id, {
      label: typeof label === 'string' ? label : undefined,
      canonical_value: typeof canonical_value === 'string' ? canonical_value : undefined,
      unit: unit === null ? null : typeof unit === 'string' ? unit : undefined,
    });
    res.json({ entity: updated, bootstrap: getBootstrapData(updated.farmer_id) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update extracted entity.';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/conversations/:id/correct', (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { transcript_original, transcript_english, correction_notes } = req.body ?? {};
    const existing = getConversations().find((c) => c.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Voice conversation not found.' });
      return;
    }

    db.prepare(
      `UPDATE conversations
       SET transcript_original = ?, transcript_english = ?, user_corrected = 1, correction_notes = ?
       WHERE id = ?`
    ).run(
      typeof transcript_original === 'string' && transcript_original.trim()
        ? transcript_original.trim()
        : existing.transcript_original,
      typeof transcript_english === 'string' && transcript_english.trim()
        ? transcript_english.trim()
        : existing.transcript_english,
      typeof correction_notes === 'string' && correction_notes.trim()
        ? correction_notes.trim()
        : 'Farmer corrected transcript directly',
      id
    );

    res.json({ bootstrap: getBootstrapData(existing.farmer_id) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save transcript correction.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/followups/:id/answer', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { answerText, audioBase64, audioMimeType, languageCode } = req.body ?? {};
    const result = await answerFollowUpQuestion({
      followUpId: id,
      answerText: typeof answerText === 'string' ? answerText : undefined,
      audioBase64: typeof audioBase64 === 'string' ? audioBase64 : undefined,
      audioMimeType: typeof audioMimeType === 'string' ? audioMimeType : 'audio/webm',
      languageCode: sanitizeLanguage(languageCode),
    });

    res.json({
      ...result,
      bootstrap: getBootstrapData(result.followUp.farmer_id),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save follow-up response.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/incidents/:id/report/regenerate', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const updated = await regenerateIncidentReport(id);
    res.json({ incident: updated, bootstrap: getBootstrapData(updated.farmer_id) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to regenerate incident report.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/incidents/:id/review', (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { expert_status, expert_notes, expert_recommendation, expert_name, severity, status } = req.body ?? {};
    const existing = getIncidents().find((i) => i.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const validExpertStatuses = new Set(['pending', 'approved', 'action_issued', 'needs_clarification']);
    const validStatuses = new Set(['open', 'follow_up_needed', 'under_review', 'resolved']);
    const validSeverities = new Set(['low', 'moderate', 'high', 'critical']);

    const nextExpertStatus =
      typeof expert_status === 'string' && validExpertStatuses.has(expert_status)
        ? expert_status
        : existing.expert_status;

    const nextStatus =
      typeof status === 'string' && validStatuses.has(status)
        ? status
        : nextExpertStatus === 'action_issued'
          ? 'resolved'
          : nextExpertStatus === 'approved'
            ? 'under_review'
            : existing.status;

    const nextSeverity =
      typeof severity === 'string' && validSeverities.has(severity) ? severity : existing.severity;

    const now = new Date().toISOString();

    db.prepare(
      `UPDATE crop_incidents
       SET expert_status = ?, expert_notes = ?, expert_recommendation = ?, expert_name = ?, severity = ?, status = ?, reviewed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      nextExpertStatus,
      typeof expert_notes === 'string' ? expert_notes.trim() : existing.expert_notes,
      typeof expert_recommendation === 'string' ? expert_recommendation.trim() : existing.expert_recommendation,
      typeof expert_name === 'string' && expert_name.trim() ? expert_name.trim() : 'Dr. Lakshmi Devi (AO, Guntur)',
      nextSeverity,
      nextStatus,
      now,
      now,
      id
    );

    res.json({ bootstrap: getBootstrapData(existing.farmer_id) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save expert review.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/farmers/:id/consent', (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const { consent_audio_storage, consent_expert_sharing } = req.body ?? {};
    const existing = db.prepare('SELECT id FROM farmers WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Farmer not found.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE farmers
       SET consent_audio_storage = ?, consent_expert_sharing = ?, consent_updated_at = ?
       WHERE id = ?`
    ).run(consent_audio_storage ? 1 : 0, consent_expert_sharing ? 1 : 0, now, id);

    res.json({ bootstrap: getBootstrapData(id) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update privacy consent.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/conversations/:id', (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = getConversations().find((c) => c.id === id);
    if (!existing) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    db.prepare('DELETE FROM graph_edges WHERE evidence_conversation_id = ?').run(id);
    db.prepare('DELETE FROM follow_up_questions WHERE conversation_id = ?').run(id);
    db.prepare('DELETE FROM conversations WHERE id = ?').run(id);

    res.json({ bootstrap: getBootstrapData(existing.farmer_id) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete voice record.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/feedback', (req: Request, res: Response) => {
  try {
    const { farmerId, incidentId, rating, comment, actorRole } = req.body ?? {};
    if (typeof farmerId !== 'string' || !farmerId.trim()) {
      res.status(400).json({ error: 'farmerId is required.' });
      return;
    }
    const validRatings = new Set(['positive', 'neutral', 'negative']);
    const safeRating = typeof rating === 'string' && validRatings.has(rating) ? rating : 'positive';
    const safeRole = actorRole === 'expert' ? 'expert' : 'farmer';
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO feedback_logs (id, farmer_id, incident_id, rating, comment, actor_role, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `fb-${crypto.randomBytes(4).toString('hex')}`,
      farmerId.trim(),
      typeof incidentId === 'string' && incidentId.trim() ? incidentId.trim() : null,
      safeRating,
      typeof comment === 'string' ? comment.trim() : '',
      safeRole,
      now
    );

    res.status(201).json({ metrics: computePilotMetrics(), bootstrap: getBootstrapData(farmerId.trim()) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to submit feedback.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/metrics', (_req: Request, res: Response) => {
  res.json(computePilotMetrics());
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AwaazIQ server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
