export type SupportedLanguageCode = 'te' | 'hi' | 'ta' | 'kn' | 'mr' | 'en';

export type EntityType =
  | 'crop'
  | 'symptom'
  | 'date'
  | 'rainfall'
  | 'location'
  | 'quantity'
  | 'treatment'
  | 'stage';

export type GraphNodeType =
  | 'crop'
  | 'symptom'
  | 'weather'
  | 'location'
  | 'incident'
  | 'treatment'
  | 'date';

export interface FarmerProfile {
  id: string;
  name: string;
  village: string;
  mandal: string;
  district: string;
  state: string;
  primary_language: SupportedLanguageCode;
  fpo_name: string;
  acreage: number;
  crops: string[];
  consent_audio_storage: boolean;
  consent_expert_sharing: boolean;
  consent_updated_at: string;
  avatar_url: string;
}

export interface VoiceConversation {
  id: string;
  farmer_id: string;
  language_code: SupportedLanguageCode;
  language_label: string;
  audio_duration_sec: number;
  audio_mime_type: string;
  transcript_original: string;
  transcript_english: string;
  extraction_confidence: number;
  user_corrected: boolean;
  correction_notes: string | null;
  consent_verified: boolean;
  created_at: string;
}

export interface ExtractedEntity {
  id: string;
  conversation_id: string;
  farmer_id: string;
  incident_id: string | null;
  entity_type: EntityType;
  label: string;
  canonical_value: string;
  original_phrase: string;
  unit: string | null;
  confidence: number;
  user_verified: boolean;
  created_at: string;
}

export interface GraphNode {
  id: string;
  farmer_id: string;
  node_type: GraphNodeType;
  label: string;
  subtitle: string;
  first_seen: string;
  last_seen: string;
  mention_count: number;
  metadata: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  farmer_id: string;
  source_id: string;
  target_id: string;
  relation: string;
  weight: number;
  evidence_conversation_id: string | null;
  created_at: string;
}

export interface StructuredIncidentReport {
  summary: string;
  symptoms_observed: string[];
  weather_and_field_context: string;
  timeline_progression: string[];
  suspected_causes: string[];
  recommended_expert_checks: string[];
  completeness_score: number;
}

export interface CropIncident {
  id: string;
  farmer_id: string;
  title: string;
  crop_name: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  status: 'open' | 'follow_up_needed' | 'under_review' | 'resolved';
  summary: string;
  delta_analysis: string;
  report: StructuredIncidentReport;
  expert_status: 'pending' | 'approved' | 'action_issued' | 'needs_clarification';
  expert_notes: string | null;
  expert_recommendation: string | null;
  expert_name: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  sample_image_url?: string | null;
}

export interface FollowUpQuestion {
  id: string;
  incident_id: string;
  farmer_id: string;
  conversation_id: string | null;
  question_local: string;
  question_english: string;
  missing_field: string;
  status: 'pending' | 'answered' | 'dismissed';
  answer_text: string | null;
  answered_at: string | null;
  created_at: string;
}

export interface FeedbackLog {
  id: string;
  farmer_id: string;
  incident_id: string | null;
  rating: 'positive' | 'neutral' | 'negative';
  comment: string;
  actor_role: 'farmer' | 'expert';
  created_at: string;
}

export interface PilotMetrics {
  total_farmers_enrolled: number;
  pilot_target_farmers: number;
  avg_extraction_accuracy: number;
  avg_report_completeness: number;
  positive_farmer_feedback_pct: number;
  total_conversations: number;
  total_incidents: number;
  expert_reviewed_count: number;
  avg_report_prep_seconds: number;
  baseline_manual_prep_seconds: number;
}

export interface BootstrapPayload {
  farmers: FarmerProfile[];
  activeFarmerId: string;
  conversations: VoiceConversation[];
  entities: ExtractedEntity[];
  graphNodes: GraphNode[];
  graphEdges: GraphEdge[];
  incidents: CropIncident[];
  followUps: FollowUpQuestion[];
  feedbackLogs: FeedbackLog[];
  metrics: PilotMetrics;
}
