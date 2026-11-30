import { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Loader2, Search, Volume2 } from 'lucide-react';
import type { CropIncident, FarmerProfile, PilotMetrics, SupportedLanguageCode } from '../types';

interface ExpertDashboardViewProps {
  farmers: FarmerProfile[];
  incidents: CropIncident[];
  metrics: PilotMetrics;
  onSubmitReview: (
    incidentId: string,
    payload: {
      expert_status: CropIncident['expert_status'];
      severity: CropIncident['severity'];
      expert_notes: string;
      expert_recommendation: string;
      expert_name: string;
    }
  ) => Promise<void>;
  onSpeakText: (text: string, languageCode: SupportedLanguageCode) => Promise<void>;
}

export function ExpertDashboardView({
  farmers,
  incidents,
  metrics,
  onSubmitReview,
  onSpeakText,
}: ExpertDashboardViewProps) {
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | CropIncident['expert_status']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(incidents[0]?.id || '');

  const filteredIncidents = incidents.filter((inc) => {
    const farmer = farmers.find((f) => f.id === inc.farmer_id);
    if (districtFilter !== 'all' && farmer?.district !== districtFilter) return false;
    if (statusFilter !== 'all' && inc.expert_status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = `${inc.title} ${inc.crop_name} ${farmer?.name || ''} ${farmer?.village || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const activeIncident =
    filteredIncidents.find((i) => i.id === selectedIncidentId) || filteredIncidents[0] || null;
  const activeFarmer = activeIncident
    ? farmers.find((f) => f.id === activeIncident.farmer_id) || null
    : null;

  const [expertName, setExpertName] = useState('Dr. Lakshmi Devi (AO, Guntur)');
  const [severity, setSeverity] = useState<CropIncident['severity']>(activeIncident?.severity || 'high');
  const [expertNotes, setExpertNotes] = useState(activeIncident?.expert_notes || '');
  const [recommendation, setRecommendation] = useState(activeIncident?.expert_recommendation || '');
  const [saving, setSaving] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (activeIncident) {
      setSeverity(activeIncident.severity);
      setExpertNotes(activeIncident.expert_notes || '');
      setRecommendation(activeIncident.expert_recommendation || '');
    }
  }, [activeIncident?.id]);

  const districts = Array.from(new Set(farmers.map((f) => f.district)));
  const pendingCount = incidents.filter((i) => i.expert_status === 'pending').length;
  const timeReductionPct = Math.round(
    ((metrics.baseline_manual_prep_seconds - metrics.avg_report_prep_seconds) /
      metrics.baseline_manual_prep_seconds) *
      100
  );

  async function handleSaveReview(nextStatus: CropIncident['expert_status']) {
    if (!activeIncident) return;
    setSaving(true);
    try {
      await onSubmitReview(activeIncident.id, {
        expert_status: nextStatus,
        severity,
        expert_notes: expertNotes,
        expert_recommendation: recommendation,
        expert_name: expertName,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 4-Column Tabular KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E7E0] rounded-xl p-4">
          <div className="text-xs text-[#525E54]">Reports Awaiting Review</div>
          <div className="font-mono text-2xl font-semibold text-[#141A15] tabular-nums mt-1">
            {pendingCount}
          </div>
          <div className="text-xs text-[#525E54] mt-1">Across {districts.length} AP districts</div>
        </div>

        <div className="bg-white border border-[#E2E7E0] rounded-xl p-4">
          <div className="text-xs text-[#525E54]">Avg Extraction Confidence</div>
          <div className="font-mono text-2xl font-semibold text-[#166534] tabular-nums mt-1">
            {metrics.avg_extraction_accuracy}%
          </div>
          <div className="text-xs text-[#525E54] mt-1">Pilot target: ≥ 85%</div>
        </div>

        <div className="bg-white border border-[#E2E7E0] rounded-xl p-4">
          <div className="text-xs text-[#525E54]">Report Prep Time Saved</div>
          <div className="font-mono text-2xl font-semibold text-[#166534] tabular-nums mt-1">
            -{timeReductionPct}%
          </div>
          <div className="text-xs text-[#525E54] font-mono tabular-nums mt-1">
            {metrics.avg_report_prep_seconds}s vs 14m manual
          </div>
        </div>

        <div className="bg-white border border-[#E2E7E0] rounded-xl p-4 flex items-center gap-3.5">
          <img
            src="/src/assets/images/avatar_officer_lakshmi_1796056452703.jpg"
            alt="Agricultural Extension Officer Dr. Lakshmi Devi"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-full object-cover border border-[#D8E2D6] shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#141A15] truncate">Dr. Lakshmi Devi</div>
            <div className="text-xs text-[#525E54] truncate">Senior Agricultural Officer · AP</div>
          </div>
        </div>
      </div>

      {/* Main Split: Incident Queue + Dossier Review */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Queue */}
        <div className="lg:col-span-5 bg-white border border-[#E2E7E0] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF2EC]">
            <h1 className="font-display text-lg font-semibold text-[#141A15]">
              Expert Review Queue
            </h1>
            <span className="text-xs font-mono text-[#525E54] tabular-nums">
              {filteredIncidents.length} dossiers
            </span>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#68756A] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search farmer, crop, or village..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                aria-label="Filter by district"
                className="px-3 py-1.5 text-xs bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
              >
                <option value="all">All Districts</option>
                {districts.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | CropIncident['expert_status'])}
                aria-label="Filter by review status"
                className="px-3 py-1.5 text-xs bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
              >
                <option value="all">All Review States</option>
                <option value="pending">Pending Officer Review</option>
                <option value="approved">Approved</option>
                <option value="action_issued">Advisory Issued</option>
                <option value="needs_clarification">Needs Clarification</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-[#EEF2EC]">
            {filteredIncidents.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#525E54]">
                No crop incident reports match the current filters.
              </div>
            ) : (
              filteredIncidents.map((inc) => {
                const farmer = farmers.find((f) => f.id === inc.farmer_id);
                const isSelected = activeIncident?.id === inc.id;
                return (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => setSelectedIncidentId(inc.id)}
                    className={`w-full text-left py-4 px-3 rounded-lg transition-colors ${
                      isSelected ? 'bg-[#F4F7F3]' : 'hover:bg-[#F8F9F7]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#141A15]">
                        {farmer?.name} · {farmer?.district}
                      </span>
                      <span className="font-mono text-[#525E54] tabular-nums">
                        {inc.report.completeness_score}% complete
                      </span>
                    </div>
                    <div className="font-display text-sm font-semibold text-[#141A15] mt-1">
                      {inc.title}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[#525E54] mt-1">
                      <span>{inc.crop_name}</span>
                      <span aria-hidden="true">·</span>
                      <span className={inc.expert_status === 'pending' ? 'text-[#B45309] font-medium' : 'text-[#166534] font-medium'}>
                        {inc.expert_status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Review Dossier */}
        <div className="lg:col-span-7 bg-white border border-[#E2E7E0] rounded-xl p-6 space-y-5">
          {activeIncident && activeFarmer ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#EEF2EC]">
                <div>
                  <div className="text-xs text-[#525E54]">
                    {activeFarmer.name} · {activeFarmer.village}, {activeFarmer.mandal}, {activeFarmer.district} · {activeFarmer.fpo_name}
                  </div>
                  <h2 className="font-display text-xl font-semibold text-[#141A15] mt-1">
                    {activeIncident.title}
                  </h2>
                </div>
                <span className="font-mono text-xs text-[#525E54] tabular-nums">
                  ID: {activeIncident.id}
                </span>
              </div>

              <div className="space-y-3 text-sm text-[#141A15]">
                <div>
                  <div className="text-xs font-semibold text-[#374239] mb-1">Structured Report Summary</div>
                  <p className="leading-relaxed">{activeIncident.report.summary}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-3.5 bg-[#F8F9F7] border border-[#E2E7E0] rounded-lg">
                    <div className="text-xs font-semibold text-[#374239] mb-1.5">
                      Timeline Progression
                    </div>
                    <ul className="space-y-1 text-xs text-[#141A15] list-disc pl-4">
                      {activeIncident.report.timeline_progression.map((t, idx) => (
                        <li key={idx}>{t}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-3.5 bg-[#F8F9F7] border border-[#E2E7E0] rounded-lg">
                    <div className="text-xs font-semibold text-[#374239] mb-1.5">
                      Recommended Agronomic Checks
                    </div>
                    <ul className="space-y-1 text-xs text-[#141A15] list-disc pl-4">
                      {activeIncident.report.recommended_expert_checks.map((c, idx) => (
                        <li key={idx}>{c}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Officer Advisory Form */}
              <div className="pt-4 border-t border-[#EEF2EC] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#374239] mb-1">
                      Reviewing Agricultural Officer
                    </label>
                    <input
                      type="text"
                      value={expertName}
                      onChange={(e) => setExpertName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#374239] mb-1">
                      Assessed Severity
                    </label>
                    <select
                      value={severity}
                      onChange={(e) => setSeverity(e.target.value as CropIncident['severity'])}
                      className="w-full px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
                    >
                      <option value="low">Low</option>
                      <option value="moderate">Moderate</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#374239] mb-1">
                    Internal Officer Notes
                  </label>
                  <input
                    type="text"
                    value={expertNotes}
                    onChange={(e) => setExpertNotes(e.target.value)}
                    placeholder="Diagnostic notes or lab verification observations..."
                    className="w-full px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-[#374239]">
                      Field Action &amp; Dosage Recommendation (Delivered to Farmer)
                    </label>
                    {recommendation.trim() && (
                      <button
                        type="button"
                        disabled={speaking}
                        onClick={async () => {
                          setSpeaking(true);
                          try {
                            await onSpeakText(recommendation, activeFarmer.primary_language);
                          } finally {
                            setSpeaking(false);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#166534] hover:underline"
                      >
                        {speaking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
                        <span>Preview Voice Readback</span>
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={recommendation}
                    onChange={(e) => setRecommendation(e.target.value)}
                    placeholder="Enter clear field action (e.g., Drain standing water, hold Urea top-dressing, apply Tricyclazole 75% WP @ 0.6 g/L)..."
                    className="w-full px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg resize-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveReview('needs_clarification')}
                    className="px-4 py-2 text-xs font-medium text-[#B45309] bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] rounded-lg"
                  >
                    Request Clarification
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveReview('approved')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#141A15] bg-[#F4F7F3] hover:bg-[#E8EFE6] border border-[#D8E2D6] rounded-lg"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Approve Report</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving || !recommendation.trim()}
                    onClick={() => handleSaveReview('action_issued')}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Issue Farmer Advisory</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-[#525E54]">
              Select an incident from the queue to review and issue field guidance.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
