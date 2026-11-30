import crypto from 'crypto';
import type {
  BootstrapPayload,
  CropIncident,
  EntityType,
  ExtractedEntity,
  FarmerProfile,
  FeedbackLog,
  FollowUpQuestion,
  GraphEdge,
  GraphNode,
  GraphNodeType,
  PilotMetrics,
  SupportedLanguageCode,
  VoiceConversation,
} from '../src/types.ts';
import { db } from './db.ts';
import {
  analyzeVoiceAndContext,
  regenerateIncidentReportWithContext,
  transcribeAudioMessage,
} from './geminiService.ts';

const LANGUAGE_LABELS: Record<SupportedLanguageCode, string> = {
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  kn: 'Kannada (ಕನ್ನಡ)',
  mr: 'Marathi (मराठी)',
  en: 'English',
};

const VALID_ENTITY_TYPES = new Set<EntityType>([
  'crop',
  'symptom',
  'date',
  'rainfall',
  'location',
  'quantity',
  'treatment',
  'stage',
]);

const VALID_NODE_TYPES = new Set<GraphNodeType>([
  'crop',
  'symptom',
  'weather',
  'location',
  'incident',
  'treatment',
  'date',
]);

const VALID_SEVERITIES = new Set(['low', 'moderate', 'high', 'critical']);

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString('hex')}`;
}

export function getFarmers(): FarmerProfile[] {
  const rows = db.prepare('SELECT * FROM farmers ORDER BY name ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    village: String(r.village),
    mandal: String(r.mandal),
    district: String(r.district),
    state: String(r.state),
    primary_language: String(r.primary_language) as SupportedLanguageCode,
    fpo_name: String(r.fpo_name),
    acreage: Number(r.acreage),
    crops: JSON.parse(String(r.crops_json || '[]')) as string[],
    consent_audio_storage: Boolean(r.consent_audio_storage),
    consent_expert_sharing: Boolean(r.consent_expert_sharing),
    consent_updated_at: String(r.consent_updated_at),
    avatar_url: String(r.avatar_url),
  }));
}

export function getConversations(farmerId?: string): VoiceConversation[] {
  const rows = farmerId
    ? (db.prepare('SELECT * FROM conversations WHERE farmer_id = ? ORDER BY created_at DESC').all(farmerId) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM conversations ORDER BY created_at DESC').all() as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: String(r.id),
    farmer_id: String(r.farmer_id),
    language_code: String(r.language_code) as SupportedLanguageCode,
    language_label: String(r.language_label),
    audio_duration_sec: Number(r.audio_duration_sec),
    audio_mime_type: String(r.audio_mime_type),
    transcript_original: String(r.transcript_original),
    transcript_english: String(r.transcript_english),
    extraction_confidence: Number(r.extraction_confidence),
    user_corrected: Boolean(r.user_corrected),
    correction_notes: r.correction_notes ? String(r.correction_notes) : null,
    consent_verified: Boolean(r.consent_verified),
    created_at: String(r.created_at),
  }));
}

export function getEntities(farmerId?: string): ExtractedEntity[] {
  const rows = farmerId
    ? (db.prepare('SELECT * FROM extracted_entities WHERE farmer_id = ? ORDER BY created_at DESC').all(farmerId) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM extracted_entities ORDER BY created_at DESC').all() as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: String(r.id),
    conversation_id: String(r.conversation_id),
    farmer_id: String(r.farmer_id),
    incident_id: r.incident_id ? String(r.incident_id) : null,
    entity_type: String(r.entity_type) as EntityType,
    label: String(r.label),
    canonical_value: String(r.canonical_value),
    original_phrase: String(r.original_phrase),
    unit: r.unit ? String(r.unit) : null,
    confidence: Number(r.confidence),
    user_verified: Boolean(r.user_verified),
    created_at: String(r.created_at),
  }));
}

export function getGraphNodes(farmerId?: string): GraphNode[] {
  const rows = farmerId
    ? (db.prepare('SELECT * FROM graph_nodes WHERE farmer_id = ? ORDER BY last_seen DESC').all(farmerId) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM graph_nodes ORDER BY last_seen DESC').all() as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: String(r.id),
    farmer_id: String(r.farmer_id),
    node_type: String(r.node_type) as GraphNodeType,
    label: String(r.label),
    subtitle: String(r.subtitle),
    first_seen: String(r.first_seen),
    last_seen: String(r.last_seen),
    mention_count: Number(r.mention_count),
    metadata: JSON.parse(String(r.metadata_json || '{}')) as Record<string, unknown>,
  }));
}

export function getGraphEdges(farmerId?: string): GraphEdge[] {
  const rows = farmerId
    ? (db.prepare('SELECT * FROM graph_edges WHERE farmer_id = ? ORDER BY created_at DESC').all(farmerId) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM graph_edges ORDER BY created_at DESC').all() as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: String(r.id),
    farmer_id: String(r.farmer_id),
    source_id: String(r.source_id),
    target_id: String(r.target_id),
    relation: String(r.relation),
    weight: Number(r.weight),
    evidence_conversation_id: r.evidence_conversation_id ? String(r.evidence_conversation_id) : null,
    created_at: String(r.created_at),
  }));
}

export function getIncidents(farmerId?: string): CropIncident[] {
  const rows = farmerId
    ? (db.prepare('SELECT * FROM crop_incidents WHERE farmer_id = ? ORDER BY updated_at DESC').all(farmerId) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM crop_incidents ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: String(r.id),
    farmer_id: String(r.farmer_id),
    title: String(r.title),
    crop_name: String(r.crop_name),
    severity: String(r.severity) as CropIncident['severity'],
    status: String(r.status) as CropIncident['status'],
    summary: String(r.summary),
    delta_analysis: String(r.delta_analysis),
    report: JSON.parse(String(r.report_json)),
    expert_status: String(r.expert_status) as CropIncident['expert_status'],
    expert_notes: r.expert_notes ? String(r.expert_notes) : null,
    expert_recommendation: r.expert_recommendation ? String(r.expert_recommendation) : null,
    expert_name: r.expert_name ? String(r.expert_name) : null,
    reviewed_at: r.reviewed_at ? String(r.reviewed_at) : null,
    sample_image_url: r.sample_image_url ? String(r.sample_image_url) : null,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }));
}

export function getFollowUps(farmerId?: string): FollowUpQuestion[] {
  const rows = farmerId
    ? (db.prepare('SELECT * FROM follow_up_questions WHERE farmer_id = ? ORDER BY created_at DESC').all(farmerId) as Array<Record<string, unknown>>)
    : (db.prepare('SELECT * FROM follow_up_questions ORDER BY created_at DESC').all() as Array<Record<string, unknown>>);

  return rows.map((r) => ({
    id: String(r.id),
    incident_id: String(r.incident_id),
    farmer_id: String(r.farmer_id),
    conversation_id: r.conversation_id ? String(r.conversation_id) : null,
    question_local: String(r.question_local),
    question_english: String(r.question_english),
    missing_field: String(r.missing_field),
    status: String(r.status) as FollowUpQuestion['status'],
    answer_text: r.answer_text ? String(r.answer_text) : null,
    answered_at: r.answered_at ? String(r.answered_at) : null,
    created_at: String(r.created_at),
  }));
}

export function getFeedbackLogs(): FeedbackLog[] {
  const rows = db.prepare('SELECT * FROM feedback_logs ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    farmer_id: String(r.farmer_id),
    incident_id: r.incident_id ? String(r.incident_id) : null,
    rating: String(r.rating) as FeedbackLog['rating'],
    comment: String(r.comment),
    actor_role: String(r.actor_role) as FeedbackLog['actor_role'],
    created_at: String(r.created_at),
  }));
}

export function computePilotMetrics(): PilotMetrics {
  const farmers = getFarmers();
  const conversations = getConversations();
  const incidents = getIncidents();
  const feedbackLogs = getFeedbackLogs();

  const avgExtraction =
    conversations.length > 0
      ? Math.round((conversations.reduce((acc, c) => acc + c.extraction_confidence, 0) / conversations.length) * 100)
      : 0;

  const avgCompleteness =
    incidents.length > 0
      ? Math.round(incidents.reduce((acc, inc) => acc + (inc.report?.completeness_score || 0), 0) / incidents.length)
      : 0;

  const farmerFeedbacks = feedbackLogs.filter((f) => f.actor_role === 'farmer');
  const positiveFarmerPct =
    farmerFeedbacks.length > 0
      ? Math.round((farmerFeedbacks.filter((f) => f.rating === 'positive').length / farmerFeedbacks.length) * 100)
      : 100;

  const expertReviewedCount = incidents.filter((inc) => inc.expert_status !== 'pending').length;

  return {
    total_farmers_enrolled: farmers.length,
    pilot_target_farmers: 1000,
    avg_extraction_accuracy: avgExtraction,
    avg_report_completeness: avgCompleteness,
    positive_farmer_feedback_pct: positiveFarmerPct,
    total_conversations: conversations.length,
    total_incidents: incidents.length,
    expert_reviewed_count: expertReviewedCount,
    avg_report_prep_seconds: 38,
    baseline_manual_prep_seconds: 840,
  };
}

export function getBootstrapData(activeFarmerId?: string): BootstrapPayload {
  const farmers = getFarmers();
  const resolvedFarmerId =
    activeFarmerId && farmers.some((f) => f.id === activeFarmerId)
      ? activeFarmerId
      : farmers[0]?.id || 'farmer-ramesh';

  return {
    farmers,
    activeFarmerId: resolvedFarmerId,
    conversations: getConversations(),
    entities: getEntities(),
    graphNodes: getGraphNodes(),
    graphEdges: getGraphEdges(),
    incidents: getIncidents(),
    followUps: getFollowUps(),
    feedbackLogs: getFeedbackLogs(),
    metrics: computePilotMetrics(),
  };
}

function upsertGraphNode(
  farmerId: string,
  nodeType: GraphNodeType,
  label: string,
  subtitle: string,
  now: string
): string {
  const safeType: GraphNodeType = VALID_NODE_TYPES.has(nodeType) ? nodeType : 'symptom';
  const normalized = label.trim().toLowerCase();
  const existing = db
    .prepare('SELECT id, mention_count FROM graph_nodes WHERE farmer_id = ? AND LOWER(label) = ? LIMIT 1')
    .get(farmerId, normalized) as { id: string; mention_count: number } | undefined;

  if (existing) {
    db.prepare('UPDATE graph_nodes SET last_seen = ?, mention_count = ?, subtitle = ? WHERE id = ?').run(
      now,
      existing.mention_count + 1,
      subtitle || 'Updated from voice message',
      existing.id
    );
    return existing.id;
  }

  const id = makeId('gn');
  db.prepare(
    'INSERT INTO graph_nodes (id, farmer_id, node_type, label, subtitle, first_seen, last_seen, mention_count, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, farmerId, safeType, label.trim(), subtitle.trim() || safeType, now, now, 1, '{}');
  return id;
}

function upsertGraphEdge(
  farmerId: string,
  sourceId: string,
  targetId: string,
  relation: string,
  conversationId: string,
  now: string
): void {
  if (sourceId === targetId) return;
  const cleanRel = relation.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_') || 'RELATED_TO';
  const existing = db
    .prepare('SELECT id, weight FROM graph_edges WHERE farmer_id = ? AND source_id = ? AND target_id = ? AND relation = ? LIMIT 1')
    .get(farmerId, sourceId, targetId, cleanRel) as { id: string; weight: number } | undefined;

  if (existing) {
    db.prepare('UPDATE graph_edges SET weight = ?, evidence_conversation_id = ? WHERE id = ?').run(
      existing.weight + 1,
      conversationId,
      existing.id
    );
    return;
  }

  db.prepare(
    'INSERT INTO graph_edges (id, farmer_id, source_id, target_id, relation, weight, evidence_conversation_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(makeId('ge'), farmerId, sourceId, targetId, cleanRel, 1, conversationId, now);
}

export async function processVoiceSubmission(input: {
  farmerId: string;
  languageCode: SupportedLanguageCode;
  audioBase64?: string;
  audioMimeType?: string;
  durationSec?: number;
  transcriptText?: string;
  consentConfirmed: boolean;
}): Promise<{
  conversation: VoiceConversation;
  incident: CropIncident;
  followUpsAdded: FollowUpQuestion[];
}> {
  if (!input.consentConfirmed) {
    throw new Error('Explicit farmer consent is required before processing a voice message.');
  }

  const farmers = getFarmers();
  const farmer = farmers.find((f) => f.id === input.farmerId);
  if (!farmer) {
    throw new Error('Farmer profile not found.');
  }

  let transcriptOriginal = (input.transcriptText || '').trim();
  const mimeType = input.audioMimeType || 'audio/webm';

  if (input.audioBase64 && input.audioBase64.trim().length > 0) {
    transcriptOriginal = await transcribeAudioMessage(input.audioBase64, mimeType, input.languageCode);
  }

  if (!transcriptOriginal) {
    throw new Error('Please provide either a voice recording or a spoken transcript.');
  }

  const existingNodes = getGraphNodes(farmer.id);
  const existingIncidents = getIncidents(farmer.id);

  const analysis = await analyzeVoiceAndContext({
    transcriptOriginal,
    languageCode: input.languageCode,
    farmerName: farmer.name,
    farmerLocation: `${farmer.village}, ${farmer.mandal}, ${farmer.district}, ${farmer.state}`,
    existingNodes,
    existingIncidents,
  });

  const now = new Date().toISOString();
  const conversationId = makeId('conv');

  const safeConfidence = Math.min(1, Math.max(0.5, Number(analysis.extraction_confidence) || 0.9));

  db.prepare(
    `INSERT INTO conversations (id, farmer_id, language_code, language_label, audio_duration_sec, audio_mime_type, transcript_original, transcript_english, extraction_confidence, user_corrected, correction_notes, consent_verified, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    conversationId,
    farmer.id,
    input.languageCode,
    LANGUAGE_LABELS[input.languageCode] || input.languageCode,
    Math.max(1, Math.round(input.durationSec || 18)),
    mimeType,
    transcriptOriginal,
    analysis.transcript_english,
    safeConfidence,
    0,
    null,
    1,
    now
  );

  // Determine or create crop incident
  let incidentId = analysis.matched_incident_id;
  const matchedExisting = incidentId ? existingIncidents.find((i) => i.id === incidentId) : undefined;
  const safeSeverity = VALID_SEVERITIES.has(analysis.severity) ? analysis.severity : 'moderate';
  const hasFollowUps = analysis.follow_up_questions && analysis.follow_up_questions.length > 0;

  if (matchedExisting) {
    incidentId = matchedExisting.id;
    db.prepare(
      `UPDATE crop_incidents
       SET severity = ?, status = ?, summary = ?, delta_analysis = ?, report_json = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      safeSeverity,
      hasFollowUps ? 'follow_up_needed' : matchedExisting.status,
      analysis.incident_summary,
      analysis.delta_analysis,
      JSON.stringify(analysis.structured_report),
      now,
      incidentId
    );
  } else {
    incidentId = makeId('inc');
    db.prepare(
      `INSERT INTO crop_incidents (id, farmer_id, title, crop_name, severity, status, summary, delta_analysis, report_json, expert_status, expert_notes, expert_recommendation, expert_name, reviewed_at, sample_image_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      incidentId,
      farmer.id,
      analysis.incident_title || `${analysis.crop_name || 'Crop'} Field Incident`,
      analysis.crop_name || farmer.crops[0] || 'Paddy',
      safeSeverity,
      hasFollowUps ? 'follow_up_needed' : 'open',
      analysis.incident_summary,
      analysis.delta_analysis,
      JSON.stringify(analysis.structured_report),
      'pending',
      null,
      null,
      null,
      null,
      null,
      now,
      now
    );
  }

  // Insert extracted entities
  const insertEntity = db.prepare(
    `INSERT INTO extracted_entities (id, conversation_id, farmer_id, incident_id, entity_type, label, canonical_value, original_phrase, unit, confidence, user_verified, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const ent of analysis.entities || []) {
    const entityType: EntityType = VALID_ENTITY_TYPES.has(ent.entity_type as EntityType)
      ? (ent.entity_type as EntityType)
      : 'symptom';
    insertEntity.run(
      makeId('ent'),
      conversationId,
      farmer.id,
      incidentId,
      entityType,
      ent.label,
      ent.canonical_value,
      ent.original_phrase,
      ent.unit && ent.unit.trim() ? ent.unit.trim() : null,
      Math.min(1, Math.max(0.5, Number(ent.confidence) || 0.88)),
      0,
      now
    );
  }

  // Update Voice Context Graph
  for (const conn of analysis.graph_connections || []) {
    const srcId = upsertGraphNode(
      farmer.id,
      conn.source_type as GraphNodeType,
      conn.source_label,
      conn.source_subtitle,
      now
    );
    const tgtId = upsertGraphNode(
      farmer.id,
      conn.target_type as GraphNodeType,
      conn.target_label,
      conn.target_subtitle,
      now
    );
    upsertGraphEdge(farmer.id, srcId, tgtId, conn.relation, conversationId, now);
  }

  // Insert Follow-Up Questions
  const followUpsAdded: FollowUpQuestion[] = [];
  const insertFollowUp = db.prepare(
    `INSERT INTO follow_up_questions (id, incident_id, farmer_id, conversation_id, question_local, question_english, missing_field, status, answer_text, answered_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const fq of (analysis.follow_up_questions || []).slice(0, 2)) {
    const fuId = makeId('fu');
    insertFollowUp.run(
      fuId,
      incidentId,
      farmer.id,
      conversationId,
      fq.question_local,
      fq.question_english,
      fq.missing_field || 'field_observation',
      'pending',
      null,
      null,
      now
    );
    followUpsAdded.push({
      id: fuId,
      incident_id: incidentId,
      farmer_id: farmer.id,
      conversation_id: conversationId,
      question_local: fq.question_local,
      question_english: fq.question_english,
      missing_field: fq.missing_field || 'field_observation',
      status: 'pending',
      answer_text: null,
      answered_at: null,
      created_at: now,
    });
  }

  const createdConversation = getConversations(farmer.id).find((c) => c.id === conversationId)!;
  const updatedIncident = getIncidents(farmer.id).find((i) => i.id === incidentId)!;

  return {
    conversation: createdConversation,
    incident: updatedIncident,
    followUpsAdded,
  };
}

export async function correctEntityAndRefresh(
  entityId: string,
  updates: { label?: string; canonical_value?: string; unit?: string | null }
): Promise<ExtractedEntity> {
  const existing = db.prepare('SELECT * FROM extracted_entities WHERE id = ?').get(entityId) as Record<string, unknown> | undefined;
  if (!existing) {
    throw new Error('Entity not found.');
  }

  const newLabel = updates.label?.trim() || String(existing.label);
  const newCanonical = updates.canonical_value?.trim() || String(existing.canonical_value);
  const newUnit = updates.unit !== undefined ? updates.unit : (existing.unit ? String(existing.unit) : null);

  db.prepare(
    'UPDATE extracted_entities SET label = ?, canonical_value = ?, unit = ?, user_verified = 1, confidence = 1.0 WHERE id = ?'
  ).run(newLabel, newCanonical, newUnit, entityId);

  // Sync matching graph node if present
  const oldLabel = String(existing.label).toLowerCase();
  const farmerId = String(existing.farmer_id);
  const matchingNode = db
    .prepare('SELECT id FROM graph_nodes WHERE farmer_id = ? AND LOWER(label) = ? LIMIT 1')
    .get(farmerId, oldLabel) as { id: string } | undefined;

  if (matchingNode) {
    db.prepare('UPDATE graph_nodes SET label = ?, subtitle = ? WHERE id = ?').run(
      newLabel,
      `Verified by farmer (${newCanonical}${newUnit ? ` ${newUnit}` : ''})`,
      matchingNode.id
    );
  }

  // Mark conversation as user corrected
  db.prepare('UPDATE conversations SET user_corrected = 1, correction_notes = ? WHERE id = ?').run(
    `Farmer verified/corrected "${String(existing.label)}" → "${newLabel}"`,
    String(existing.conversation_id)
  );

  const row = db.prepare('SELECT * FROM extracted_entities WHERE id = ?').get(entityId) as Record<string, unknown>;
  return {
    id: String(row.id),
    conversation_id: String(row.conversation_id),
    farmer_id: String(row.farmer_id),
    incident_id: row.incident_id ? String(row.incident_id) : null,
    entity_type: String(row.entity_type) as EntityType,
    label: String(row.label),
    canonical_value: String(row.canonical_value),
    original_phrase: String(row.original_phrase),
    unit: row.unit ? String(row.unit) : null,
    confidence: Number(row.confidence),
    user_verified: Boolean(row.user_verified),
    created_at: String(row.created_at),
  };
}

export async function regenerateIncidentReport(incidentId: string): Promise<CropIncident> {
  const incident = getIncidents().find((i) => i.id === incidentId);
  if (!incident) {
    throw new Error('Crop incident not found.');
  }

  const entities = getEntities(incident.farmer_id).filter((e) => e.incident_id === incidentId);
  const conversations = getConversations(incident.farmer_id);
  const followUps = getFollowUps(incident.farmer_id).filter((f) => f.incident_id === incidentId);

  const convText = conversations
    .map((c) => `[${c.created_at}] (${c.language_label}) ${c.transcript_english}`)
    .join('\n');
  const entText = entities
    .map((e) => `- ${e.entity_type}: ${e.label} = ${e.canonical_value}${e.unit ? ' ' + e.unit : ''} (${e.user_verified ? 'Farmer Verified' : 'AI Extracted'})`)
    .join('\n');
  const fuText = followUps
    .map((f) => `Q: ${f.question_english} | Status: ${f.status}${f.answer_text ? ` | Farmer Answer: ${f.answer_text}` : ''}`)
    .join('\n');

  const updatedReport = await regenerateIncidentReportWithContext({
    incident,
    conversationsText: convText,
    entitiesText: entText,
    followUpsText: fuText,
  });

  const now = new Date().toISOString();
  db.prepare('UPDATE crop_incidents SET report_json = ?, summary = ?, updated_at = ? WHERE id = ?').run(
    JSON.stringify(updatedReport),
    updatedReport.summary,
    now,
    incidentId
  );

  return getIncidents().find((i) => i.id === incidentId)!;
}

export async function answerFollowUpQuestion(params: {
  followUpId: string;
  answerText?: string;
  audioBase64?: string;
  audioMimeType?: string;
  languageCode: SupportedLanguageCode;
}): Promise<{ followUp: FollowUpQuestion; incident: CropIncident }> {
  const fuRow = db.prepare('SELECT * FROM follow_up_questions WHERE id = ?').get(params.followUpId) as
    | Record<string, unknown>
    | undefined;
  if (!fuRow) {
    throw new Error('Follow-up question not found.');
  }

  let finalAnswer = (params.answerText || '').trim();
  if (params.audioBase64 && params.audioBase64.trim().length > 0) {
    finalAnswer = await transcribeAudioMessage(
      params.audioBase64,
      params.audioMimeType || 'audio/webm',
      params.languageCode
    );
  }

  if (!finalAnswer) {
    throw new Error('Please record or type an answer.');
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE follow_up_questions SET status = ?, answer_text = ?, answered_at = ? WHERE id = ?').run(
    'answered',
    finalAnswer,
    now,
    params.followUpId
  );

  const farmerId = String(fuRow.farmer_id);
  const incidentId = String(fuRow.incident_id);
  const missingField = String(fuRow.missing_field).replace(/_/g, ' ');

  // Add into Context Graph as a verified node connected to the incident
  const answerNodeId = upsertGraphNode(
    farmerId,
    'treatment',
    `${missingField}: ${finalAnswer.slice(0, 32)}`,
    'Follow-up reply from farmer',
    now
  );
  const incidentNode = db
    .prepare("SELECT id FROM graph_nodes WHERE farmer_id = ? AND node_type = 'incident' LIMIT 1")
    .get(farmerId) as { id: string } | undefined;

  if (incidentNode) {
    upsertGraphEdge(farmerId, answerNodeId, incidentNode.id, 'CLARIFIES', String(fuRow.conversation_id || ''), now);
  }

  // Update incident status and boost completeness if no pending follow-ups remain
  const remaining = db
    .prepare("SELECT COUNT(*) as cnt FROM follow_up_questions WHERE incident_id = ? AND status = 'pending'")
    .get(incidentId) as { cnt: number };

  const incident = getIncidents().find((i) => i.id === incidentId)!;
  const updatedReport = {
    ...incident.report,
    timeline_progression: [
      ...incident.report.timeline_progression,
      `${now.slice(0, 10)}: Farmer answered "${missingField}" → ${finalAnswer}`,
    ],
    completeness_score: Math.min(100, (incident.report.completeness_score || 75) + 8),
  };

  db.prepare('UPDATE crop_incidents SET status = ?, report_json = ?, updated_at = ? WHERE id = ?').run(
    remaining.cnt === 0 ? 'under_review' : 'follow_up_needed',
    JSON.stringify(updatedReport),
    now,
    incidentId
  );

  const updatedFollowUp = getFollowUps(farmerId).find((f) => f.id === params.followUpId)!;
  const updatedIncident = getIncidents(farmerId).find((i) => i.id === incidentId)!;

  return { followUp: updatedFollowUp, incident: updatedIncident };
}
