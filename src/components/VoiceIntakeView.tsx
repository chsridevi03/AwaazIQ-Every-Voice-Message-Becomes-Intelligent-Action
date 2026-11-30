import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Loader2,
  Mic,
  Send,
  ShieldCheck,
  Square,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ExtractedEntity,
  FarmerProfile,
  FollowUpQuestion,
  SupportedLanguageCode,
  VoiceConversation,
} from '../types';

interface VoiceIntakeViewProps {
  farmer: FarmerProfile;
  languageCode: SupportedLanguageCode;
  conversations: VoiceConversation[];
  entities: ExtractedEntity[];
  followUps: FollowUpQuestion[];
  onProcessVoice: (payload: {
    audioBase64?: string;
    audioMimeType?: string;
    durationSec?: number;
    transcriptText?: string;
    consentConfirmed: boolean;
  }) => Promise<void>;
  onCorrectEntity: (entityId: string, updates: { label: string; canonical_value: string; unit: string | null }) => Promise<void>;
  onCorrectTranscript: (conversationId: string, transcriptOriginal: string, transcriptEnglish: string) => Promise<void>;
  onAnswerFollowUp: (followUpId: string, payload: { answerText?: string; audioBase64?: string; audioMimeType?: string }) => Promise<void>;
  onSpeakText: (text: string, languageCode: SupportedLanguageCode) => Promise<void>;
  isProcessing: boolean;
  autoFocusMicSignal: number;
}

const SAMPLE_VOICE_NOTES: Record<
  SupportedLanguageCode,
  Array<{ title: string; transcript: string; durationSec: number }>
> = {
  te: [
    {
      title: 'Paddy Leaf Blast Follow-up (Telugu)',
      transcript:
        'అయ్యా, ప్లాట్ B లో నిలిచిన వర్షపు నీటిని నిన్న సాయంత్రం కాలువ ద్వారా బయటకు పంపాను. కానీ ఆకు మచ్చలు ఇప్పుడు అర ఎకరం నుండి ముప్పావు ఎకరానికి వ్యాపించాయి. నాలుగు రోజుల క్రితం 40 మిల్లీమీటర్ల వర్షం పడింది.',
      durationSec: 21,
    },
    {
      title: 'Chilli Flower Drop Report (Telugu)',
      transcript:
        'నా తూర్పు పొలంలో తేజ మిర్చి పూత రాలిపోతోంది. రాత్రిపూట చలి ఎక్కువగా ఉండటం వల్ల ఆకుల అడుగున పేనుబంక కనిపిస్తోంది. ఎకరానికి ఎంత మందు కొట్టాలో చెప్పండి.',
      durationSec: 18,
    },
  ],
  hi: [
    {
      title: 'Cotton Bollworm Field Update (Hindi)',
      transcript:
        'नमस्ते, अदोनी के दक्षिण खेत में हमने दो फेरोमोन ट्रैप लगाए हैं और कल रात 11 पतंगे फंसे। 3 एकड़ कपास में लगभग 20 प्रतिशत टिंडों पर नुकसान दिख रहा है।',
      durationSec: 20,
    },
    {
      title: 'Groundnut Leaf Spot (Hindi)',
      transcript:
        'बारिश के बाद मूंगफली की फसल में नीचे की पत्तियों पर काले धब्बे आ रहे हैं। फसल 45 दिन की हो गई है।',
      durationSec: 16,
    },
  ],
  ta: [
    {
      title: 'Paddy Stem Borer Alert (Tamil)',
      transcript:
        'வணக்கம், மேற்கு வயலில் 35 நாள் நெல் பயிரில் தண்டு துளைப்பான் தாக்குதல் தெரிகிறது. நேற்று 30 மில்லிமீட்டர் மழை பெய்தது.',
      durationSec: 17,
    },
  ],
  kn: [
    {
      title: 'Groundnut Wilt Observation (Kannada)',
      transcript:
        'ನಮಸ್ಕಾರ, ಪೂರ್ವ ಜಮೀನಿನಲ್ಲಿ ಶೇಂಗಾ ಬೆಳೆಗೆ ಬೂದು ರೋಗ ಕಾಣಿಸಿಕೊಂಡಿದೆ. ಕಳೆದ ವಾರ 45 ಮಿಮೀ ಮಳೆಯಾಗಿದೆ.',
      durationSec: 18,
    },
  ],
  mr: [
    {
      title: 'Cotton Aphid Report (Marathi)',
      transcript:
        'नमस्कार, माझ्या कापसाच्या पिकावर मावा किडीचा प्रादुर्भाव वाढला आहे. दोन दिवसांपूर्वी २५ मिमी पाऊस झाला.',
      durationSec: 17,
    },
  ],
  en: [
    {
      title: 'Paddy Drainage & Blast Update (English)',
      transcript:
        'Plot B drainage channel was cleared yesterday evening, but brown spots have spread to 0.75 acres after 40 mm rainfall earlier this week.',
      durationSec: 15,
    },
  ],
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function VoiceIntakeView({
  farmer,
  languageCode,
  conversations,
  entities,
  followUps,
  onProcessVoice,
  onCorrectEntity,
  onCorrectTranscript,
  onAnswerFollowUp,
  onSpeakText,
  isProcessing,
  autoFocusMicSignal,
}: VoiceIntakeViewProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [consentChecked, setConsentChecked] = useState(true);
  const [manualText, setManualText] = useState('');
  const [recordedBlob, setRecordedBlob] = useState<{ base64: string; mimeType: string; durationSec: number } | null>(null);

  const [editingEntityId, setEditingEntityId] = useState<string | null>(null);
  const [editEntityLabel, setEditEntityLabel] = useState('');
  const [editEntityValue, setEditEntityValue] = useState('');
  const [editEntityUnit, setEditEntityUnit] = useState('');

  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editConvOriginal, setEditConvOriginal] = useState('');
  const [editConvEnglish, setEditConvEnglish] = useState('');

  const [followUpDrafts, setFollowUpDrafts] = useState<Record<string, string>>({});
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [answeringId, setAnsweringId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const micSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (autoFocusMicSignal > 0 && micSectionRef.current) {
      micSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [autoFocusMicSignal]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  async function blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error('Failed to read audio file.'));
      reader.readAsDataURL(blob);
    });
  }

  async function startRecording() {
    setMicError(null);
    setRecordedBlob(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError('Microphone capture is unavailable in this browser. Upload an audio file or type/select a regional voice sample below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : 'audio/webm';

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      const startedAt = Date.now();
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        const audioBlob = new Blob(chunksRef.current, { type: mimeType });
        const base64 = await blobToBase64(audioBlob);
        setRecordedBlob({ base64, mimeType, durationSec });
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      setMicError('Microphone permission denied or no microphone detected. You can upload an audio clip or test with a regional voice sample below.');
    }
  }

  function stopRecording() {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMicError(null);
    const base64 = await blobToBase64(file);
    const mime = file.type || 'audio/mp3';
    await onProcessVoice({
      audioBase64: base64,
      audioMimeType: mime,
      durationSec: Math.max(5, Math.round(file.size / 16000)),
      consentConfirmed: consentChecked,
    });
    e.target.value = '';
  }

  async function submitRecordedAudio() {
    if (!recordedBlob) return;
    await onProcessVoice({
      audioBase64: recordedBlob.base64,
      audioMimeType: recordedBlob.mimeType,
      durationSec: recordedBlob.durationSec,
      consentConfirmed: consentChecked,
    });
    setRecordedBlob(null);
  }

  async function submitTranscriptText(textToSend?: string, duration = 18) {
    const content = (textToSend ?? manualText).trim();
    if (!content) return;
    await onProcessVoice({
      transcriptText: content,
      durationSec: duration,
      consentConfirmed: consentChecked,
    });
    if (!textToSend) setManualText('');
  }

  async function handleSpeak(id: string, text: string) {
    setSpeakingId(id);
    try {
      await onSpeakText(text, languageCode);
    } finally {
      setSpeakingId(null);
    }
  }

  async function handleFollowUpReply(fu: FollowUpQuestion) {
    const answer = (followUpDrafts[fu.id] || '').trim();
    if (!answer) return;
    setAnsweringId(fu.id);
    try {
      await onAnswerFollowUp(fu.id, { answerText: answer });
      setFollowUpDrafts((prev) => ({ ...prev, [fu.id]: '' }));
    } finally {
      setAnsweringId(null);
    }
  }

  const pendingFollowUps = followUps.filter((f) => f.status === 'pending');
  const samples = SAMPLE_VOICE_NOTES[languageCode] || SAMPLE_VOICE_NOTES.te;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Column: Voice Recording, Upload & Conversation History */}
      <div className="lg:col-span-7 space-y-6" ref={micSectionRef}>
        <section className="bg-white border border-[#E2E7E0] rounded-xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EEF2EC]">
            <div>
              <h1 className="font-display text-2xl font-semibold text-[#141A15]">
                Speak in Your Field Language
              </h1>
              <p className="text-sm text-[#525E54] mt-1">
                Record a voice note, upload audio, or enter a regional field update to update {farmer.name}&apos;s Voice Context Graph.
              </p>
            </div>
            <div className="text-right font-mono text-xs text-[#525E54] tabular-nums">
              <div>{farmer.village}, {farmer.mandal}</div>
              <div>{farmer.district} · {farmer.acreage} acres</div>
            </div>
          </div>

          {/* Primary Microphone Control */}
          <div className="py-6 flex flex-col sm:flex-row items-center gap-6">
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              disabled={isProcessing}
              aria-label={isRecording ? 'Stop Voice Recording' : 'Start Voice Recording'}
              className={`w-24 h-24 rounded-full flex flex-col items-center justify-center gap-1 font-medium text-white transition-all shrink-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#166534]/30 ${
                isRecording
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] scale-105'
                  : 'bg-[#166534] hover:bg-[#14532D]'
              } disabled:opacity-50`}
            >
              {isRecording ? (
                <>
                  <Square className="w-7 h-7 fill-current" aria-hidden="true" />
                  <span className="text-xs font-mono tabular-nums">{formatDuration(recordSeconds)}</span>
                </>
              ) : (
                <>
                  <Mic className="w-8 h-8" aria-hidden="true" />
                  <span className="text-xs">Tap to Speak</span>
                </>
              )}
            </button>

            <div className="flex-1 w-full space-y-3">
              {isRecording ? (
                <div className="space-y-2">
                  <div className="text-sm font-medium text-[#DC2626]">
                    Listening in {languageCode.toUpperCase()} — tap square to finish recording
                  </div>
                  <div className="flex items-center gap-1 h-8" aria-hidden="true">
                    {Array.from({ length: 24 }).map((_, idx) => (
                      <span
                        key={idx}
                        className="w-1.5 bg-[#166534] rounded-full animate-pulse"
                        style={{
                          height: `${24 + ((idx * 17 + recordSeconds * 11) % 68)}%`,
                          animationDelay: `${idx * 45}ms`,
                        }}
                      />
                    ))}
                  </div>
                </div>
              ) : recordedBlob ? (
                <div className="p-4 bg-[#F4F7F3] border border-[#D8E2D6] rounded-lg flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[#141A15]">
                      Voice clip ready ({formatDuration(recordedBlob.durationSec)})
                    </div>
                    <div className="text-xs text-[#525E54]">
                      Click Process Voice to transcribe and connect to the Context Graph.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRecordedBlob(null)}
                      className="px-3 py-2 text-xs font-medium text-[#525E54] hover:text-[#141A15] rounded-lg"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={submitRecordedAudio}
                      disabled={isProcessing || !consentChecked}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg disabled:opacity-50"
                    >
                      {isProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Analyze Voice Message</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isProcessing || !consentChecked}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#141A15] bg-[#F4F7F3] hover:bg-[#E8EFE6] border border-[#D8E2D6] rounded-lg transition-colors min-h-[42px] disabled:opacity-50"
                    >
                      <Upload className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                      <span>Upload Audio File</span>
                    </button>
                    <span className="text-xs text-[#525E54]">Supports WAV, MP3, WebM, M4A</span>
                  </div>
                  <label className="flex items-start gap-2.5 text-xs text-[#434E45] cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={consentChecked}
                      onChange={(e) => setConsentChecked(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#166534] rounded"
                    />
                    <span>
                      <ShieldCheck className="w-3.5 h-3.5 inline mr-1 text-[#166534]" aria-hidden="true" />
                      Farmer consent confirmed for speech processing, Context Graph memory, and FPO officer review.
                    </span>
                  </label>
                </div>
              )}

              {micError && (
                <p className="text-xs text-[#B45309] bg-[#FEF3C7]/60 border border-[#FDE68A] rounded-lg px-3 py-2">
                  {micError}
                </p>
              )}
            </div>
          </div>

          {/* Regional Voice Note Input & Quick Pilot Samples */}
          <div className="pt-5 border-t border-[#EEF2EC] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#374239]">
                Quick Field Voice Note or Regional Text Input
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {samples.map((sample) => (
                  <button
                    key={sample.title}
                    type="button"
                    disabled={isProcessing || !consentChecked}
                    onClick={() => submitTranscriptText(sample.transcript, sample.durationSec)}
                    className="px-3 py-1.5 text-xs font-medium text-[#166534] bg-[#ECFDF3] hover:bg-[#DCFCE7] border border-[#BBF7D0] rounded-md transition-colors disabled:opacity-50"
                  >
                    Try: {sample.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <textarea
                rows={2}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Or type/dictate a field message in Telugu, Hindi, Tamil, Kannada, Marathi, or English..."
                className="flex-1 px-3.5 py-2.5 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534] focus:bg-white resize-none"
              />
              <button
                type="button"
                onClick={() => submitTranscriptText()}
                disabled={isProcessing || !manualText.trim() || !consentChecked}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg transition-colors disabled:opacity-50 min-h-[44px] shrink-0"
              >
                {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                <span>Process Note</span>
              </button>
            </div>
          </div>
        </section>

        {/* Conversation History with Inline Transcript Correction */}
        <section className="bg-white border border-[#E2E7E0] rounded-xl p-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#EEF2EC]">
            <h2 className="font-display text-lg font-semibold text-[#141A15]">
              Voice Conversation History
            </h2>
            <span className="text-xs font-mono text-[#525E54] tabular-nums">
              {conversations.length} messages recorded
            </span>
          </div>

          {conversations.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#525E54]">
              No voice messages logged for {farmer.name} yet. Record or submit your first field update above.
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2EC]">
              {conversations.map((conv) => {
                const isEditing = editingConvId === conv.id;
                return (
                  <article key={conv.id} className="py-5 first:pt-4 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#525E54]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#141A15]">{conv.language_label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(conv.created_at).toLocaleString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{conv.audio_duration_sec}s</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[#166534]">
                          {Math.round(conv.extraction_confidence * 100)}% confidence
                        </span>
                        {conv.user_corrected && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#B45309] font-medium">Farmer Corrected</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSpeak(conv.id, conv.transcript_original)}
                          disabled={speakingId === conv.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#166534] hover:bg-[#ECFDF3] rounded-md transition-colors"
                        >
                          {speakingId === conv.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Volume2 className="w-3.5 h-3.5" />
                          )}
                          <span>Listen</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingConvId(conv.id);
                            setEditConvOriginal(conv.transcript_original);
                            setEditConvEnglish(conv.transcript_english);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#525E54] hover:text-[#141A15] hover:bg-[#F4F7F3] rounded-md transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Correct</span>
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-3 pt-2 bg-[#F8F9F7] p-3.5 rounded-lg border border-[#D8E2D6]">
                        <div>
                          <label className="block text-xs font-medium text-[#374239] mb-1">
                            Original Regional Transcript
                          </label>
                          <textarea
                            rows={2}
                            value={editConvOriginal}
                            onChange={(e) => setEditConvOriginal(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-white border border-[#D8E2D6] rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#374239] mb-1">
                            English Translation
                          </label>
                          <textarea
                            rows={2}
                            value={editConvEnglish}
                            onChange={(e) => setEditConvEnglish(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-white border border-[#D8E2D6] rounded-md"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingConvId(null)}
                            className="px-3 py-1.5 text-xs font-medium text-[#525E54]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onCorrectTranscript(conv.id, editConvOriginal, editConvEnglish);
                              setEditingConvId(null);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#166534] rounded-md"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save Correction</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <p className="text-[15px] leading-relaxed text-[#141A15] font-medium">
                          {conv.transcript_original}
                        </p>
                        <p className="text-sm text-[#525E54] leading-relaxed">
                          {conv.transcript_english}
                        </p>
                        {conv.correction_notes && (
                          <p className="text-xs text-[#B45309] pt-0.5">
                            Correction log: {conv.correction_notes}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Smart Follow-ups, Structured Extractions & Field Context */}
      <div className="lg:col-span-5 space-y-6">
        {/* Smart Follow-up Questions */}
        <section className="bg-white border border-[#E2E7E0] rounded-xl p-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#EEF2EC]">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141A15]">
                Smart Follow-up Questions
              </h2>
              <p className="text-xs text-[#525E54] mt-0.5">
                Asked automatically when crop or weather details are incomplete
              </p>
            </div>
            <span className="text-xs font-mono text-[#B45309] tabular-nums">
              {pendingFollowUps.length} pending
            </span>
          </div>

          {pendingFollowUps.length === 0 ? (
            <div className="py-6 text-sm text-[#525E54]">
              All critical context fields have been captured for active incidents.
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2EC]">
              {pendingFollowUps.map((fu) => (
                <div key={fu.id} className="py-4 first:pt-4 last:pb-0 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="text-xs font-mono text-[#B45309] uppercase tracking-wide">
                        Missing: {fu.missing_field.replace(/_/g, ' ')}
                      </div>
                      <p className="text-sm font-semibold text-[#141A15] leading-snug">
                        {fu.question_local}
                      </p>
                      <p className="text-xs text-[#525E54]">{fu.question_english}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSpeak(fu.id, fu.question_local)}
                      disabled={speakingId === fu.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#166534] bg-[#ECFDF3] hover:bg-[#DCFCE7] rounded-md shrink-0"
                    >
                      {speakingId === fu.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                      <span>Listen</span>
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={followUpDrafts[fu.id] || ''}
                      onChange={(e) =>
                        setFollowUpDrafts((prev) => ({ ...prev, [fu.id]: e.target.value }))
                      }
                      placeholder="Reply in Telugu, Hindi, or English..."
                      className="flex-1 px-3 py-2 text-sm bg-[#F8F9F7] border border-[#D8E2D6] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#166534]"
                    />
                    <button
                      type="button"
                      disabled={answeringId === fu.id || !(followUpDrafts[fu.id] || '').trim()}
                      onClick={() => handleFollowUpReply(fu)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#166534] hover:bg-[#14532D] rounded-lg disabled:opacity-50 shrink-0"
                    >
                      {answeringId === fu.id ? 'Saving...' : 'Submit'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Extracted Entities Table with Farmer Verification / Correction */}
        <section className="bg-white border border-[#E2E7E0] rounded-xl p-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#EEF2EC]">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141A15]">
                Extracted Field Intelligence
              </h2>
              <p className="text-xs text-[#525E54] mt-0.5">
                Tap edit to correct any crop, rainfall, or quantity extracted by AI
              </p>
            </div>
            <span className="text-xs font-mono text-[#525E54] tabular-nums">
              {entities.length} facts
            </span>
          </div>

          <div className="divide-y divide-[#EEF2EC]">
            {entities.slice(0, 8).map((ent) => {
              const isEditing = editingEntityId === ent.id;
              return (
                <div key={ent.id} className="py-3.5 first:pt-3 last:pb-0">
                  {isEditing ? (
                    <div className="space-y-2 bg-[#F8F9F7] p-3 rounded-lg border border-[#D8E2D6]">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={editEntityLabel}
                          onChange={(e) => setEditEntityLabel(e.target.value)}
                          placeholder="Label"
                          className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E2D6] rounded"
                        />
                        <input
                          type="text"
                          value={editEntityValue}
                          onChange={(e) => setEditEntityValue(e.target.value)}
                          placeholder="Canonical value"
                          className="px-2.5 py-1.5 text-xs bg-white border border-[#D8E2D6] rounded"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={editEntityUnit}
                          onChange={(e) => setEditEntityUnit(e.target.value)}
                          placeholder="Unit (optional: mm, kg, acres)"
                          className="w-40 px-2.5 py-1.5 text-xs bg-white border border-[#D8E2D6] rounded"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingEntityId(null)}
                            className="p-1.5 text-[#525E54] hover:text-[#141A15]"
                            aria-label="Cancel edit"
                          >
                            <X className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onCorrectEntity(ent.id, {
                                label: editEntityLabel,
                                canonical_value: editEntityValue,
                                unit: editEntityUnit.trim() || null,
                              });
                              setEditingEntityId(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#166534] rounded"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-[#525E54]">
                          <span className="font-mono uppercase text-[#166534] font-medium">
                            {ent.entity_type}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {Math.round(ent.confidence * 100)}%
                          </span>
                          {ent.user_verified && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#166534] font-medium">Verified</span>
                            </>
                          )}
                        </div>
                        <div className="text-sm font-medium text-[#141A15] truncate mt-0.5">
                          {ent.label}
                        </div>
                        <div className="text-xs text-[#525E54] truncate">
                          &ldquo;{ent.original_phrase}&rdquo;
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEntityId(ent.id);
                          setEditEntityLabel(ent.label);
                          setEditEntityValue(ent.canonical_value);
                          setEditEntityUnit(ent.unit || '');
                        }}
                        className="p-1.5 text-[#525E54] hover:text-[#141A15] hover:bg-[#F4F7F3] rounded-md shrink-0"
                        aria-label={`Correct ${ent.label}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Grounded Pilot Region Visual Card */}
        <section className="relative overflow-hidden rounded-xl border border-[#E2E7E0] bg-[#142619]">
          <img
            src="/src/assets/images/farmer_rice_paddy_ap_1796056449881.jpg"
            alt="Irrigated paddy fields in Andhra Pradesh pilot district"
            referrerPolicy="no-referrer"
            className="w-full h-44 object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex flex-col justify-end p-5 text-white">
            <div className="text-xs text-white/80">
              {farmer.fpo_name} · {farmer.district}, {farmer.state}
            </div>
            <div className="font-display text-base font-semibold mt-0.5">
              Andhra Pradesh 1,000-Farmer Multilingual Pilot
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
