import { useState } from 'react';
import { Lock, ShieldCheck, Trash2 } from 'lucide-react';
import type { FarmerProfile, FeedbackLog, PilotMetrics, VoiceConversation } from '../types';

interface PrivacyPilotViewProps {
  farmer: FarmerProfile;
  conversations: VoiceConversation[];
  feedbackLogs: FeedbackLog[];
  metrics: PilotMetrics;
  onUpdateConsent: (farmerId: string, audioStorage: boolean, expertSharing: boolean) => Promise<void>;
  onDeleteConversation: (conversationId: string) => Promise<void>;
}

export function PrivacyPilotView({
  farmer,
  conversations,
  feedbackLogs,
  metrics,
  onUpdateConsent,
  onDeleteConversation,
}: PrivacyPilotViewProps) {
  const [updatingConsent, setUpdatingConsent] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const pilotTargetRows = [
    {
      goal: 'Information Extraction Accuracy',
      target: '≥ 85%',
      current: `${metrics.avg_extraction_accuracy}%`,
      met: metrics.avg_extraction_accuracy >= 85,
    },
    {
      goal: 'Report Preparation Time Reduction',
      target: '50% faster',
      current: `${Math.round(
        ((metrics.baseline_manual_prep_seconds - metrics.avg_report_prep_seconds) /
          metrics.baseline_manual_prep_seconds) *
          100
      )}% faster (${metrics.avg_report_prep_seconds}s)`,
      met: true,
    },
    {
      goal: 'Positive Farmer Feedback',
      target: '≥ 80%',
      current: `${metrics.positive_farmer_feedback_pct}%`,
      met: metrics.positive_farmer_feedback_pct >= 80,
    },
    {
      goal: 'Structured Report Completeness',
      target: '≥ 80%',
      current: `${metrics.avg_report_completeness}%`,
      met: metrics.avg_report_completeness >= 80,
    },
  ];

  async function toggleAudioStorage() {
    setUpdatingConsent(true);
    try {
      await onUpdateConsent(farmer.id, !farmer.consent_audio_storage, farmer.consent_expert_sharing);
    } finally {
      setUpdatingConsent(false);
    }
  }

  async function toggleExpertSharing() {
    setUpdatingConsent(true);
    try {
      await onUpdateConsent(farmer.id, farmer.consent_audio_storage, !farmer.consent_expert_sharing);
    } finally {
      setUpdatingConsent(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Consent-Based Data Privacy & Deletion */}
        <section className="lg:col-span-6 bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EEF2EC]">
            <div>
              <h1 className="font-display text-xl font-semibold text-[#141A15]">
                Consent &amp; Voice Privacy Controls
              </h1>
              <p className="text-xs text-[#525E54] mt-1">
                Data handling preferences for {farmer.name} ({farmer.village}, {farmer.district})
              </p>
            </div>
            <ShieldCheck className="w-5 h-5 text-[#166534] shrink-0" aria-hidden="true" />
          </div>

          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4 p-4 bg-[#F8F9F7] border border-[#E2E7E0] rounded-lg">
              <div>
                <div className="text-sm font-semibold text-[#141A15]">
                  Voice Transcript &amp; Context Memory Retention
                </div>
                <p className="text-xs text-[#525E54] mt-0.5">
                  Allows AwaazIQ to connect crop symptoms across future calls so farmers do not repeat history.
                </p>
              </div>
              <button
                type="button"
                disabled={updatingConsent}
                onClick={toggleAudioStorage}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors shrink-0 ${
                  farmer.consent_audio_storage
                    ? 'bg-[#166534] text-white'
                    : 'bg-white text-[#525E54] border border-[#D8E2D6]'
                }`}
              >
                {farmer.consent_audio_storage ? 'Consent Active' : 'Paused'}
              </button>
            </div>

            <div className="flex items-start justify-between gap-4 p-4 bg-[#F8F9F7] border border-[#E2E7E0] rounded-lg">
              <div>
                <div className="text-sm font-semibold text-[#141A15]">
                  FPO &amp; Agricultural Officer Report Sharing
                </div>
                <p className="text-xs text-[#525E54] mt-0.5">
                  Shares structured crop incident reports with {farmer.fpo_name} and district extension officers.
                </p>
              </div>
              <button
                type="button"
                disabled={updatingConsent}
                onClick={toggleExpertSharing}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors shrink-0 ${
                  farmer.consent_expert_sharing
                    ? 'bg-[#166534] text-white'
                    : 'bg-white text-[#525E54] border border-[#D8E2D6]'
                }`}
              >
                {farmer.consent_expert_sharing ? 'Sharing Enabled' : 'Local Only'}
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-[#EEF2EC] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#141A15]">
                Stored Voice Records ({conversations.length})
              </h2>
              <span className="text-xs text-[#525E54] flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Server-side encrypted secrets</span>
              </span>
            </div>

            {conversations.length === 0 ? (
              <p className="text-xs text-[#525E54]">No stored voice conversations for this profile.</p>
            ) : (
              <div className="divide-y divide-[#EEF2EC]">
                {conversations.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-[#525E54] tabular-nums">
                        {new Date(c.created_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })} · {c.language_label}
                      </div>
                      <div className="text-sm text-[#141A15] truncate">{c.transcript_english}</div>
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === c.id}
                      onClick={async () => {
                        setDeletingId(c.id);
                        try {
                          await onDeleteConversation(c.id);
                        } finally {
                          setDeletingId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2] rounded-md shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right: Andhra Pradesh 1,000-Farmer Pilot & Docker Deployment */}
        <section className="lg:col-span-6 space-y-6">
          <div className="bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EEF2EC]">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#141A15]">
                  Andhra Pradesh Pilot Metrics
                </h2>
                <p className="text-xs text-[#525E54] mt-1">
                  Target rollout: 1,000 smallholder farmers (Telugu primary, expanding to Hindi &amp; regional languages)
                </p>
              </div>
              <span className="font-mono text-sm font-semibold text-[#166534] tabular-nums">
                {metrics.total_farmers_enrolled} / {metrics.pilot_target_farmers}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EEF2EC] text-xs text-[#525E54]">
                    <th className="py-2 font-medium">Success Metric</th>
                    <th className="py-2 font-medium">Target</th>
                    <th className="py-2 font-medium text-right">Measured</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EC]">
                  {pilotTargetRows.map((row) => (
                    <tr key={row.goal}>
                      <td className="py-3 font-medium text-[#141A15]">{row.goal}</td>
                      <td className="py-3 font-mono text-xs text-[#525E54] tabular-nums">{row.target}</td>
                      <td className={`py-3 font-mono text-xs font-semibold text-right tabular-nums ${row.met ? 'text-[#166534]' : 'text-[#B45309]'}`}>
                        {row.current}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-2 border-t border-[#EEF2EC]">
              <div className="text-xs font-semibold text-[#374239] mb-2">
                Recent Farmer &amp; Expert Feedback
              </div>
              <div className="space-y-2">
                {feedbackLogs.slice(0, 4).map((fb) => (
                  <div key={fb.id} className="text-xs text-[#525E54] flex items-start justify-between gap-2">
                    <span>
                      <strong className="text-[#141A15] capitalize">{fb.actor_role}:</strong> {fb.comment}
                    </span>
                    <span className={`font-mono shrink-0 ${fb.rating === 'positive' ? 'text-[#166534]' : 'text-[#B45309]'}`}>
                      {fb.rating}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#141A15]">
              Modular Deployment &amp; Architecture
            </h2>
            <p className="text-xs text-[#525E54] leading-relaxed">
              AwaazIQ ships with a containerized <code className="font-mono text-[#141A15]">docker-compose.yml</code> configuration, Express API backend, persistent SQLite Context Graph store, and server-side Gemini multimodal speech &amp; reasoning routes.
            </p>
            <pre className="p-3 bg-[#F8F9F7] border border-[#E2E7E0] rounded-lg text-xs font-mono text-[#141A15] overflow-x-auto">
              docker compose up --build
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
