import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import type { CropIncident, ExtractedEntity, FarmerProfile, SupportedLanguageCode, VoiceConversation } from '../types';

interface IncidentTimelineViewProps {
  farmer: FarmerProfile;
  incidents: CropIncident[];
  conversations: VoiceConversation[];
  entities: ExtractedEntity[];
  onRegenerateReport: (incidentId: string) => Promise<void>;
  onSpeakText: (text: string, languageCode: SupportedLanguageCode) => Promise<void>;
  onSubmitFeedback: (incidentId: string, rating: 'positive' | 'negative', comment: string) => Promise<void>;
}

function SeverityLabel({ severity }: { severity: CropIncident['severity'] }) {
  const map: Record<CropIncident['severity'], { text: string; color: string }> = {
    low: { text: 'Low Severity', color: 'text-[#166534]' },
    moderate: { text: 'Moderate Severity', color: 'text-[#B45309]' },
    high: { text: 'High Severity', color: 'text-[#C2410C]' },
    critical: { text: 'Critical Alert', color: 'text-[#DC2626]' },
  };
  const cfg = map[severity] || map.moderate;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${cfg.color}`}>
      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
      <span>{cfg.text}</span>
    </span>
  );
}

export function IncidentTimelineView({
  farmer,
  incidents,
  conversations,
  entities,
  onRegenerateReport,
  onSpeakText,
  onSubmitFeedback,
}: IncidentTimelineViewProps) {
  const [selectedId, setSelectedId] = useState<string>(incidents[0]?.id || '');
  const [regenerating, setRegenerating] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState<Record<string, 'positive' | 'negative'>>({});

  const activeIncident = incidents.find((i) => i.id === selectedId) || incidents[0] || null;

  const relatedEntities = activeIncident
    ? entities.filter((e) => e.incident_id === activeIncident.id)
    : [];
  const relatedConversationIds = new Set(relatedEntities.map((e) => e.conversation_id));
  const relatedConversations = conversations
    .filter((c) => relatedConversationIds.has(c.id))
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  async function handleRegenerate() {
    if (!activeIncident) return;
    setRegenerating(true);
    try {
      await onRegenerateReport(activeIncident.id);
    } finally {
      setRegenerating(false);
    }
  }

  async function handleListen() {
    if (!activeIncident) return;
    setSpeaking(true);
    try {
      const advisoryPart = activeIncident.expert_recommendation
        ? ` Officer advisory: ${activeIncident.expert_recommendation}`
        : '';
      await onSpeakText(
        `${activeIncident.title}. ${activeIncident.report.summary}${advisoryPart}`,
        farmer.primary_language
      );
    } finally {
      setSpeaking(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Crop Incident List */}
      <div className="lg:col-span-4 bg-white border border-[#E2E7E0] rounded-xl p-5 space-y-4">
        <div className="pb-3 border-b border-[#EEF2EC]">
          <h1 className="font-display text-xl font-semibold text-[#141A15]">
            Crop Incident Timeline
          </h1>
          <p className="text-xs text-[#525E54] mt-1">
            Chronological crop problems &amp; structured AI reports for {farmer.name}
          </p>
        </div>

        {incidents.length === 0 ? (
          <div className="py-8 text-sm text-[#525E54]">
            No crop incidents recorded yet for this farmer.
          </div>
        ) : (
          <div className="space-y-2.5">
            {incidents.map((inc) => {
              const isSelected = activeIncident?.id === inc.id;
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedId(inc.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-[#F4F7F3] border-[#166534]'
                      : 'bg-white border-[#E2E7E0] hover:bg-[#F8F9F7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[#525E54]">
                    <SeverityLabel severity={inc.severity} />
                    <span className="font-mono tabular-nums">
                      {inc.report.completeness_score}% complete
                    </span>
                  </div>
                  <div className="font-display text-sm font-semibold text-[#141A15] mt-1.5">
                    {inc.title}
                  </div>
                  <div className="text-xs text-[#525E54] mt-1">
                    {inc.crop_name} · {inc.status.replace(/_/g, ' ')}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Chronological Progression + AI Structured Report */}
      <div className="lg:col-span-8 space-y-6">
        {activeIncident ? (
          <>
            <section className="bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EEF2EC]">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#525E54]">
                    <SeverityLabel severity={activeIncident.severity} />
                    <span aria-hidden="true">·</span>
                    <span>{activeIncident.crop_name}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Updated {new Date(activeIncident.updated_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </span>
                  </div>
                  <h2 className="font-display text-2xl font-semibold text-[#141A15]">
                    {activeIncident.title}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleListen}
                    disabled={speaking}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#166534] bg-[#ECFDF3] hover:bg-[#DCFCE7] rounded-lg transition-colors"
                  >
                    {speaking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>Listen</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    disabled={regenerating}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#141A15] bg-[#F4F7F3] hover:bg-[#E8EFE6] border border-[#D8E2D6] rounded-lg transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                    <span>{regenerating ? 'Updating...' : 'Re-synthesize Report'}</span>
                  </button>
                </div>
              </div>

              {/* Delta Analysis Banner */}
              <div className="p-4 bg-[#F8F9F7] border border-[#E2E7E0] rounded-lg space-y-1">
                <div className="text-xs font-semibold text-[#166534]">
                  Context Graph Change &amp; Progression Analysis
                </div>
                <p className="text-sm text-[#141A15] leading-relaxed">
                  {activeIncident.delta_analysis}
                </p>
              </div>

              {/* Optional Field Sample Photo */}
              {activeIncident.sample_image_url && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center pt-1">
                  <div className="md:col-span-5 overflow-hidden rounded-lg border border-[#E2E7E0] bg-[#EEF2EC]">
                    <img
                      src={activeIncident.sample_image_url}
                      alt={`${activeIncident.crop_name} field symptom inspection`}
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover"
                    />
                  </div>
                  <div className="md:col-span-7 space-y-2">
                    <div className="text-xs font-semibold text-[#374239]">
                      AI Structured Incident Summary
                    </div>
                    <p className="text-sm text-[#141A15] leading-relaxed">
                      {activeIncident.report.summary}
                    </p>
                    <div className="text-xs text-[#525E54]">
                      {activeIncident.report.weather_and_field_context}
                    </div>
                  </div>
                </div>
              )}

              {!activeIncident.sample_image_url && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#374239]">
                    AI Structured Incident Summary
                  </div>
                  <p className="text-sm text-[#141A15] leading-relaxed">
                    {activeIncident.report.summary}
                  </p>
                  <div className="text-xs text-[#525E54]">
                    {activeIncident.report.weather_and_field_context}
                  </div>
                </div>
              )}

              {/* Structured Report Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 border-t border-[#EEF2EC]">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#374239]">
                    Observed Symptoms
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[#141A15] list-disc pl-4">
                    {activeIncident.report.symptoms_observed.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#374239]">
                    Suspected Causes &amp; Officer Checks
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[#141A15] list-disc pl-4">
                    {activeIncident.report.suspected_causes.map((item, idx) => (
                      <li key={`c-${idx}`}>{item}</li>
                    ))}
                    {activeIncident.report.recommended_expert_checks.map((item, idx) => (
                      <li key={`r-${idx}`} className="text-[#166534]">{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Expert Recommendation if Issued */}
              {activeIncident.expert_recommendation && (
                <div className="p-4 bg-[#ECFDF3] border border-[#BBF7D0] rounded-lg space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#14532D]">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Agricultural Officer Advisory · {activeIncident.expert_name || 'Extension Officer'}</span>
                  </div>
                  <p className="text-sm text-[#141A15] leading-relaxed">
                    {activeIncident.expert_recommendation}
                  </p>
                </div>
              )}

              {/* Farmer Feedback Capture */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EEF2EC]">
                <span className="text-xs text-[#525E54]">
                  Was this timeline &amp; crop report accurate and easy to understand?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onSubmitFeedback(activeIncident.id, 'positive', 'Farmer confirmed incident report helpful');
                      setFeedbackSent((prev) => ({ ...prev, [activeIncident.id]: 'positive' }));
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      feedbackSent[activeIncident.id] === 'positive'
                        ? 'bg-[#166534] text-white border-[#166534]'
                        : 'bg-white text-[#141A15] border-[#D8E2D6] hover:bg-[#F4F7F3]'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span>Helpful</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onSubmitFeedback(activeIncident.id, 'negative', 'Farmer requested clearer regional explanation');
                      setFeedbackSent((prev) => ({ ...prev, [activeIncident.id]: 'negative' }));
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      feedbackSent[activeIncident.id] === 'negative'
                        ? 'bg-[#B45309] text-white border-[#B45309]'
                        : 'bg-white text-[#141A15] border-[#D8E2D6] hover:bg-[#F4F7F3]'
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5" />
                    <span>Needs Clarification</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Chronological Voice Event Timeline */}
            <section className="bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#EEF2EC]">
                <h3 className="font-display text-lg font-semibold text-[#141A15]">
                  Chronological Voice &amp; Field Log
                </h3>
                <span className="text-xs font-mono text-[#525E54] tabular-nums">
                  {activeIncident.report.timeline_progression.length} milestones
                </span>
              </div>

              <ol className="space-y-4">
                {activeIncident.report.timeline_progression.map((step, idx) => {
                  const matchingConv = relatedConversations[idx];
                  return (
                    <li key={idx} className="flex gap-4">
                      <div className="flex flex-col items-center shrink-0 pt-1">
                        <Clock className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                        {idx < activeIncident.report.timeline_progression.length - 1 && (
                          <div className="w-px flex-1 bg-[#D8E2D6] my-1.5" />
                        )}
                      </div>
                      <div className="pb-2 space-y-1">
                        <p className="text-sm font-medium text-[#141A15]">{step}</p>
                        {matchingConv && (
                          <p className="text-xs text-[#525E54] flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 shrink-0 text-[#68756A]" aria-hidden="true" />
                            <span>
                              {matchingConv.language_label}: &ldquo;{matchingConv.transcript_original}&rdquo;
                            </span>
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          </>
        ) : (
          <div className="bg-white border border-[#E2E7E0] rounded-xl p-10 text-center text-sm text-[#525E54]">
            Select or record a voice incident to inspect its timeline and AI-generated report.
          </div>
        )}
      </div>
    </div>
  );
}
