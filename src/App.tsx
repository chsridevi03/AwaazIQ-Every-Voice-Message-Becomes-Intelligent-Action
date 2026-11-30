import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { TopNav, type ActiveTab } from './components/TopNav';
import { VoiceIntakeView } from './components/VoiceIntakeView';
import { ContextGraphView } from './components/ContextGraphView';
import { IncidentTimelineView } from './components/IncidentTimelineView';
import { ExpertDashboardView } from './components/ExpertDashboardView';
import { PrivacyPilotView } from './components/PrivacyPilotView';
import type { BootstrapPayload, CropIncident, SupportedLanguageCode } from './types';

const LANGUAGE_OPTIONS: Array<{ code: SupportedLanguageCode; label: string }> = [
  { code: 'te', label: 'తెలుగు · Telugu' },
  { code: 'hi', label: 'हिन्दी · Hindi' },
  { code: 'ta', label: 'தமிழ் · Tamil' },
  { code: 'kn', label: 'ಕನ್ನಡ · Kannada' },
  { code: 'mr', label: 'मराठी · Marathi' },
  { code: 'en', label: 'English' },
];

export default function App() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('intake');
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguageCode>('te');
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessingVoice, setIsProcessingVoice] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [micFocusSignal, setMicFocusSignal] = useState(0);

  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [newFarmerName, setNewFarmerName] = useState('');
  const [newFarmerVillage, setNewFarmerVillage] = useState('');
  const [newFarmerDistrict, setNewFarmerDistrict] = useState('Guntur');
  const [newFarmerCrops, setNewFarmerCrops] = useState('Sona Masoori Paddy');
  const [newFarmerLang, setNewFarmerLang] = useState<SupportedLanguageCode>('te');

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const loadBootstrap = useCallback(async (farmerId?: string) => {
    setIsLoading(true);
    setBannerError(null);
    try {
      const qs = farmerId ? `?farmerId=${encodeURIComponent(farmerId)}` : '';
      const res = await fetch(`/api/bootstrap${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load AwaazIQ workspace.');
      setData(json as BootstrapPayload);
      const activeFarmer = (json as BootstrapPayload).farmers.find(
        (f) => f.id === (json as BootstrapPayload).activeFarmerId
      );
      if (activeFarmer) {
        setSelectedLanguage(activeFarmer.primary_language);
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to connect to AwaazIQ server.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  function handleSelectFarmer(farmerId: string) {
    if (!data) return;
    const farmer = data.farmers.find((f) => f.id === farmerId);
    setData({ ...data, activeFarmerId: farmerId });
    if (farmer) setSelectedLanguage(farmer.primary_language);
  }

  async function handleProcessVoice(payload: {
    audioBase64?: string;
    audioMimeType?: string;
    durationSec?: number;
    transcriptText?: string;
    consentConfirmed: boolean;
  }) {
    if (!data) return;
    setIsProcessingVoice(true);
    setBannerError(null);
    setBannerSuccess(null);

    try {
      const res = await fetch('/api/voice/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          farmerId: data.activeFarmerId,
          languageCode: selectedLanguage,
          ...payload,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Voice processing failed.');

      setData(json.bootstrap as BootstrapPayload);
      setBannerSuccess(
        `Voice processed and connected to Context Graph (${json.incident?.title || 'Incident updated'}).`
      );
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to process voice message.');
    } finally {
      setIsProcessingVoice(false);
    }
  }

  async function handleSpeakText(text: string, languageCode: SupportedLanguageCode) {
    setBannerError(null);
    try {
      const res = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, languageCode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Unable to generate audio readback.');

      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      const audio = new Audio(`data:${json.mimeType || 'audio/wav'};base64,${json.audioBase64}`);
      audioPlayerRef.current = audio;
      await audio.play();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Speech playback failed.');
    }
  }

  async function handleCorrectEntity(
    entityId: string,
    updates: { label: string; canonical_value: string; unit: string | null }
  ) {
    setBannerError(null);
    const res = await fetch(`/api/entities/${encodeURIComponent(entityId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || 'Failed to update entity.');
      return;
    }
    setData(json.bootstrap as BootstrapPayload);
    setBannerSuccess('Farmer correction saved and synced to the Voice Context Graph.');
  }

  async function handleCorrectTranscript(
    conversationId: string,
    transcriptOriginal: string,
    transcriptEnglish: string
  ) {
    setBannerError(null);
    const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/correct`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript_original: transcriptOriginal,
        transcript_english: transcriptEnglish,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || 'Failed to save transcript correction.');
      return;
    }
    setData(json.bootstrap as BootstrapPayload);
    setBannerSuccess('Transcript correction saved.');
  }

  async function handleAnswerFollowUp(
    followUpId: string,
    payload: { answerText?: string; audioBase64?: string; audioMimeType?: string }
  ) {
    setBannerError(null);
    const res = await fetch(`/api/followups/${encodeURIComponent(followUpId)}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, languageCode: selectedLanguage }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || 'Failed to submit follow-up answer.');
      return;
    }
    setData(json.bootstrap as BootstrapPayload);
    setBannerSuccess('Follow-up answer added to the Voice Context Graph and Incident Report.');
  }

  async function handleRegenerateReport(incidentId: string) {
    setBannerError(null);
    const res = await fetch(`/api/incidents/${encodeURIComponent(incidentId)}/report/regenerate`, {
      method: 'POST',
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || 'Failed to re-synthesize report.');
      return;
    }
    setData(json.bootstrap as BootstrapPayload);
    setBannerSuccess('Structured Crop Incident Report refreshed with latest verified context.');
  }

  async function handleSubmitReview(
    incidentId: string,
    payload: {
      expert_status: CropIncident['expert_status'];
      severity: CropIncident['severity'];
      expert_notes: string;
      expert_recommendation: string;
      expert_name: string;
    }
  ) {
    setBannerError(null);
    const res = await fetch(`/api/incidents/${encodeURIComponent(incidentId)}/review`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || 'Failed to save officer review.');
      return;
    }
    setData(json.bootstrap as BootstrapPayload);
    setBannerSuccess('Agricultural officer review saved.');
  }

  async function handleUpdateConsent(farmerId: string, audioStorage: boolean, expertSharing: boolean) {
    setBannerError(null);
    const res = await fetch(`/api/farmers/${encodeURIComponent(farmerId)}/consent`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        consent_audio_storage: audioStorage,
        consent_expert_sharing: expertSharing,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || 'Failed to update privacy settings.');
      return;
    }
    setData(json.bootstrap as BootstrapPayload);
    setBannerSuccess('Privacy consent preferences updated.');
  }

  async function handleDeleteConversation(conversationId: string) {
    setBannerError(null);
    const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || 'Failed to delete conversation.');
      return;
    }
    setData(json.bootstrap as BootstrapPayload);
    setBannerSuccess('Voice conversation deleted from storage.');
  }

  async function handleSubmitFeedback(incidentId: string, rating: 'positive' | 'negative', comment: string) {
    if (!data) return;
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        farmerId: data.activeFarmerId,
        incidentId,
        rating,
        comment,
        actorRole: 'farmer',
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setData(json.bootstrap as BootstrapPayload);
      setBannerSuccess('Thank you — farmer feedback recorded for the AP pilot.');
    }
  }

  async function handleEnrollFarmer(e: React.FormEvent) {
    e.preventDefault();
    if (!newFarmerName.trim()) return;
    setBannerError(null);
    const res = await fetch('/api/farmers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newFarmerName.trim(),
        village: newFarmerVillage.trim() || 'Tenali',
        district: newFarmerDistrict,
        primary_language: newFarmerLang,
        crops: newFarmerCrops,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerError(json.error || 'Failed to enroll farmer.');
      return;
    }
    setData(json as BootstrapPayload);
    setSelectedLanguage(newFarmerLang);
    setShowEnrollModal(false);
    setNewFarmerName('');
    setNewFarmerVillage('');
    setBannerSuccess('New farmer profile enrolled in Andhra Pradesh pilot.');
  }

  const activeFarmer =
    data?.farmers.find((f) => f.id === data.activeFarmerId) || data?.farmers[0] || null;
  const farmerConversations = data
    ? data.conversations.filter((c) => c.farmer_id === activeFarmer?.id)
    : [];
  const farmerEntities = data
    ? data.entities.filter((e) => e.farmer_id === activeFarmer?.id)
    : [];
  const farmerNodes = data
    ? data.graphNodes.filter((n) => n.farmer_id === activeFarmer?.id)
    : [];
  const farmerEdges = data
    ? data.graphEdges.filter((e) => e.farmer_id === activeFarmer?.id)
    : [];
  const farmerIncidents = data
    ? data.incidents.filter((i) => i.farmer_id === activeFarmer?.id)
    : [];
  const farmerFollowUps = data
    ? data.followUps.filter((f) => f.farmer_id === activeFarmer?.id)
    : [];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9F7] text-[#141A15]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickRecord={() => {
          setActiveTab('intake');
          setMicFocusSignal((n) => n + 1);
        }}
      />

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Workspace Context Toolbar */}
        {data && activeFarmer && (
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E2E7E0]">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src={activeFarmer.avatar_url}
                  alt={activeFarmer.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-[#D8E2D6] shrink-0"
                />
                <div>
                  <label htmlFor="farmer-select" className="sr-only">
                    Active Farmer Profile
                  </label>
                  <select
                    id="farmer-select"
                    value={activeFarmer.id}
                    onChange={(e) => handleSelectFarmer(e.target.value)}
                    className="text-sm font-semibold text-[#141A15] bg-transparent border-0 pr-2 focus:outline-none cursor-pointer"
                  >
                    {data.farmers.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} · {f.village}, {f.district}
                      </option>
                    ))}
                  </select>
                  <div className="text-xs text-[#525E54]">
                    {activeFarmer.fpo_name} · {activeFarmer.crops.join(', ')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowEnrollModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#166534] bg-[#ECFDF3] hover:bg-[#DCFCE7] border border-[#BBF7D0] rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enroll Farmer</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label htmlFor="lang-select" className="text-xs font-medium text-[#525E54]">
                  Voice Language
                </label>
                <select
                  id="lang-select"
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value as SupportedLanguageCode)}
                  className="px-3 py-1.5 text-sm font-medium bg-white border border-[#D8E2D6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
              <span className="hidden xl:inline text-xs text-[#525E54]">
                Every Voice Message Becomes Intelligent Action
              </span>
            </div>
          </div>
        )}

        {/* Feedback / Error Notices */}
        {bannerError && (
          <div className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-lg text-sm flex items-center justify-between gap-3">
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-xs font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
        {bannerSuccess && (
          <div className="p-3.5 bg-[#ECFDF3] border border-[#BBF7D0] text-[#14532D] rounded-lg text-sm flex items-center justify-between gap-3">
            <span>{bannerSuccess}</span>
            <button
              type="button"
              onClick={() => setBannerSuccess(null)}
              className="text-xs font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Loading State or Active Tab */}
        {isLoading || !data || !activeFarmer ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-72 bg-white border border-[#E2E7E0] rounded-xl animate-pulse" />
            <div className="lg:col-span-5 h-72 bg-white border border-[#E2E7E0] rounded-xl animate-pulse" />
          </div>
        ) : (
          <>
            {activeTab === 'intake' && (
              <VoiceIntakeView
                farmer={activeFarmer}
                languageCode={selectedLanguage}
                conversations={farmerConversations}
                entities={farmerEntities}
                followUps={farmerFollowUps}
                onProcessVoice={handleProcessVoice}
                onCorrectEntity={handleCorrectEntity}
                onCorrectTranscript={handleCorrectTranscript}
                onAnswerFollowUp={handleAnswerFollowUp}
                onSpeakText={handleSpeakText}
                isProcessing={isProcessingVoice}
                autoFocusMicSignal={micFocusSignal}
              />
            )}

            {activeTab === 'graph' && (
              <ContextGraphView
                farmer={activeFarmer}
                nodes={farmerNodes}
                edges={farmerEdges}
                conversations={farmerConversations}
              />
            )}

            {activeTab === 'timeline' && (
              <IncidentTimelineView
                farmer={activeFarmer}
                incidents={farmerIncidents}
                conversations={farmerConversations}
                entities={farmerEntities}
                onRegenerateReport={handleRegenerateReport}
                onSpeakText={handleSpeakText}
                onSubmitFeedback={handleSubmitFeedback}
              />
            )}

            {activeTab === 'expert' && (
              <ExpertDashboardView
                farmers={data.farmers}
                incidents={data.incidents}
                metrics={data.metrics}
                onSubmitReview={handleSubmitReview}
                onSpeakText={handleSpeakText}
              />
            )}

            {activeTab === 'privacy' && (
              <PrivacyPilotView
                farmer={activeFarmer}
                conversations={farmerConversations}
                feedbackLogs={data.feedbackLogs}
                metrics={data.metrics}
                onUpdateConsent={handleUpdateConsent}
                onDeleteConversation={handleDeleteConversation}
              />
            )}
          </>
        )}
      </main>

      {/* Enroll New Farmer Modal */}
      {showEnrollModal && (
        <div
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="enroll-title"
        >
          <div className="bg-white border border-[#E2E7E0] rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF2EC]">
              <h2 id="enroll-title" className="font-display text-lg font-semibold text-[#141A15]">
                Enroll Farmer in AP Pilot
              </h2>
              <button
                type="button"
                onClick={() => setShowEnrollModal(false)}
                className="p-1 text-[#525E54] hover:text-[#141A15]"
                aria-label="Close enrollment dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEnrollFarmer} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#374239] mb-1">Farmer Name</label>
                <input
                  type="text"
                  required
                  value={newFarmerName}
                  onChange={(e) => setNewFarmerName(e.target.value)}
                  placeholder="e.g., Venkateswara Rao"
                  className="w-full px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#374239] mb-1">Village</label>
                  <input
                    type="text"
                    value={newFarmerVillage}
                    onChange={(e) => setNewFarmerVillage(e.target.value)}
                    placeholder="e.g., Repalle"
                    className="w-full px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374239] mb-1">District</label>
                  <input
                    type="text"
                    value={newFarmerDistrict}
                    onChange={(e) => setNewFarmerDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#374239] mb-1">Primary Language</label>
                  <select
                    value={newFarmerLang}
                    onChange={(e) => setNewFarmerLang(e.target.value as SupportedLanguageCode)}
                    className="w-full px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
                  >
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l.code} value={l.code}>{l.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#374239] mb-1">Crops</label>
                  <input
                    type="text"
                    value={newFarmerCrops}
                    onChange={(e) => setNewFarmerCrops(e.target.value)}
                    placeholder="Paddy, Chilli"
                    className="w-full px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEnrollModal(false)}
                  className="px-4 py-2 text-xs font-medium text-[#525E54]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg"
                >
                  Create Farmer Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <footer className="border-t border-[#E2E7E0] bg-white mt-10">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#525E54]">
          <span>AwaazIQ · Multilingual Agricultural Voice Intelligence</span>
          <span>Andhra Pradesh Pilot · Telugu, Hindi &amp; Regional Indian Languages</span>
        </div>
      </footer>
    </div>
  );
}
