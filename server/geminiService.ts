import { GoogleGenAI, Type } from '@google/genai';
import type { CropIncident, GraphNode, SupportedLanguageCode } from '../src/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const LANGUAGE_NAMES: Record<SupportedLanguageCode, string> = {
  te: 'Telugu (తెలుగు)',
  hi: 'Hindi (हिन्दी)',
  ta: 'Tamil (தமிழ்)',
  kn: 'Kannada (ಕನ್ನಡ)',
  mr: 'Marathi (मराठी)',
  en: 'English',
};

export interface GeminiAnalysisResult {
  transcript_english: string;
  extraction_confidence: number;
  entities: Array<{
    entity_type: 'crop' | 'symptom' | 'date' | 'rainfall' | 'location' | 'quantity' | 'treatment' | 'stage';
    label: string;
    canonical_value: string;
    original_phrase: string;
    unit: string;
    confidence: number;
  }>;
  matched_incident_id: string | null;
  incident_title: string;
  crop_name: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  incident_summary: string;
  delta_analysis: string;
  graph_connections: Array<{
    source_label: string;
    source_type: 'crop' | 'symptom' | 'weather' | 'location' | 'incident' | 'treatment' | 'date';
    source_subtitle: string;
    relation: string;
    target_label: string;
    target_type: 'crop' | 'symptom' | 'weather' | 'location' | 'incident' | 'treatment' | 'date';
    target_subtitle: string;
  }>;
  follow_up_questions: Array<{
    question_local: string;
    question_english: string;
    missing_field: string;
  }>;
  structured_report: {
    summary: string;
    symptoms_observed: string[];
    weather_and_field_context: string;
    timeline_progression: string[];
    suspected_causes: string[];
    recommended_expert_checks: string[];
    completeness_score: number;
  };
}

export async function transcribeAudioMessage(
  base64Audio: string,
  mimeType: string,
  languageCode: SupportedLanguageCode
): Promise<string> {
  const ai = getGeminiClient();
  const languageName = LANGUAGE_NAMES[languageCode] || 'Telugu';

  const audioPart = {
    inlineData: {
      mimeType,
      data: base64Audio,
    },
  };

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        audioPart,
        {
          text: `Transcribe this agricultural voice message verbatim in ${languageName}. Preserve the exact spoken regional language script (for example Telugu script for Telugu, Devanagari for Hindi, Tamil script for Tamil, Kannada script for Kannada) along with numbers, crop names, rainfall figures, and plot names. Return only the transcription text.`,
        },
      ],
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Transcription returned empty text. Please try speaking closer to the microphone.');
  }
  return text;
}

export async function analyzeVoiceAndContext(params: {
  transcriptOriginal: string;
  languageCode: SupportedLanguageCode;
  farmerName: string;
  farmerLocation: string;
  existingNodes: GraphNode[];
  existingIncidents: CropIncident[];
}): Promise<GeminiAnalysisResult> {
  const ai = getGeminiClient();
  const languageName = LANGUAGE_NAMES[params.languageCode] || 'Telugu';

  const existingNodesSummary = params.existingNodes
    .map((n) => `- [${n.node_type}] ${n.label} (${n.subtitle}, mentions: ${n.mention_count})`)
    .join('\n');

  const existingIncidentsSummary = params.existingIncidents
    .map((inc) => `- ID: "${inc.id}" | Title: ${inc.title} | Crop: ${inc.crop_name} | Status: ${inc.status} | Summary: ${inc.summary}`)
    .join('\n');

  const prompt = `You are AwaazIQ's agricultural Voice Context Graph reasoning engine supporting smallholder farmers in India (initial pilot in Andhra Pradesh).

Farmer: ${params.farmerName} (${params.farmerLocation})
Spoken Language: ${languageName} (${params.languageCode})
Current Timestamp: ${new Date().toISOString()}

Farmer's Existing Voice Context Graph Nodes:
${existingNodesSummary || 'None yet (first conversation).'}

Farmer's Existing Crop Incidents:
${existingIncidentsSummary || 'None yet.'}

New Voice Transcript (${languageName}):
"""
${params.transcriptOriginal}
"""

Tasks:
1. Translate the transcript accurately into natural English (transcript_english).
2. Extract all structured agricultural entities: crop, symptom, date, rainfall, location, quantity, treatment, and crop growth stage. Provide original_phrase in the source script, a clear English label, canonical_value, unit (empty string if none), and confidence (0.0 to 1.0).
3. Decide whether this voice message continues an existing Crop Incident (return its exact ID in matched_incident_id) or starts a new incident (matched_incident_id = "").
4. Produce delta_analysis explaining what changed or progressed compared to prior conversations in the Context Graph (or initial baseline if first report).
5. Propose 2 to 6 graph_connections (source -> relation -> target) linking crops, locations, weather/rainfall, symptoms, treatments, and the incident node so the Voice Context Graph connects historical and new facts.
6. Generate 1 to 2 smart, respectful follow-up questions for critical missing agronomic details (e.g., drainage, spray history, trap counts, days since onset, acreage affected). Provide each question in BOTH ${languageName} (question_local) and English (question_english).
7. Generate a structured_report ready for an Agricultural Extension Officer, with completeness_score from 0 to 100.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are an expert Indian agronomy and multilingual NLP extraction system. Always ground extracted values strictly in the farmer transcript and existing context without fabricating unseen measurements.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          transcript_english: { type: Type.STRING },
          extraction_confidence: { type: Type.NUMBER },
          entities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                entity_type: { type: Type.STRING },
                label: { type: Type.STRING },
                canonical_value: { type: Type.STRING },
                original_phrase: { type: Type.STRING },
                unit: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
              },
              required: ['entity_type', 'label', 'canonical_value', 'original_phrase', 'unit', 'confidence'],
            },
          },
          matched_incident_id: { type: Type.STRING },
          incident_title: { type: Type.STRING },
          crop_name: { type: Type.STRING },
          severity: { type: Type.STRING },
          incident_summary: { type: Type.STRING },
          delta_analysis: { type: Type.STRING },
          graph_connections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                source_label: { type: Type.STRING },
                source_type: { type: Type.STRING },
                source_subtitle: { type: Type.STRING },
                relation: { type: Type.STRING },
                target_label: { type: Type.STRING },
                target_type: { type: Type.STRING },
                target_subtitle: { type: Type.STRING },
              },
              required: [
                'source_label',
                'source_type',
                'source_subtitle',
                'relation',
                'target_label',
                'target_type',
                'target_subtitle',
              ],
            },
          },
          follow_up_questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question_local: { type: Type.STRING },
                question_english: { type: Type.STRING },
                missing_field: { type: Type.STRING },
              },
              required: ['question_local', 'question_english', 'missing_field'],
            },
          },
          structured_report: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              symptoms_observed: { type: Type.ARRAY, items: { type: Type.STRING } },
              weather_and_field_context: { type: Type.STRING },
              timeline_progression: { type: Type.ARRAY, items: { type: Type.STRING } },
              suspected_causes: { type: Type.ARRAY, items: { type: Type.STRING } },
              recommended_expert_checks: { type: Type.ARRAY, items: { type: Type.STRING } },
              completeness_score: { type: Type.INTEGER },
            },
            required: [
              'summary',
              'symptoms_observed',
              'weather_and_field_context',
              'timeline_progression',
              'suspected_causes',
              'recommended_expert_checks',
              'completeness_score',
            ],
          },
        },
        required: [
          'transcript_english',
          'extraction_confidence',
          'entities',
          'matched_incident_id',
          'incident_title',
          'crop_name',
          'severity',
          'incident_summary',
          'delta_analysis',
          'graph_connections',
          'follow_up_questions',
          'structured_report',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText) as GeminiAnalysisResult;
  return {
    ...parsed,
    matched_incident_id: parsed.matched_incident_id?.trim() ? parsed.matched_incident_id.trim() : null,
  };
}

export async function synthesizeRegionalSpeech(text: string, languageCode: SupportedLanguageCode): Promise<string> {
  const ai = getGeminiClient();
  const languageName = LANGUAGE_NAMES[languageCode] || 'Telugu';

  const response = await ai.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text,
            speechMetadata: {
              style: `Warm, calm, clear agricultural extension advisor speaking naturally in ${languageName}`,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Speech synthesis did not return audio data.');
  }
  return base64Audio;
}

export async function regenerateIncidentReportWithContext(params: {
  incident: CropIncident;
  conversationsText: string;
  entitiesText: string;
  followUpsText: string;
}): Promise<CropIncident['report']> {
  const ai = getGeminiClient();

  const prompt = `Re-synthesize the structured Crop Incident Report below after farmer corrections and follow-up answers.

Incident Title: ${params.incident.title}
Crop: ${params.incident.crop_name}

All Farmer Conversations:
${params.conversationsText}

Verified & Corrected Entities:
${params.entitiesText}

Follow-up Q&A:
${params.followUpsText}

Update the report with accurate timeline progression, weather/field context, suspected causes, and a realistic completeness_score (0-100).`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          symptoms_observed: { type: Type.ARRAY, items: { type: Type.STRING } },
          weather_and_field_context: { type: Type.STRING },
          timeline_progression: { type: Type.ARRAY, items: { type: Type.STRING } },
          suspected_causes: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommended_expert_checks: { type: Type.ARRAY, items: { type: Type.STRING } },
          completeness_score: { type: Type.INTEGER },
        },
        required: [
          'summary',
          'symptoms_observed',
          'weather_and_field_context',
          'timeline_progression',
          'suspected_causes',
          'recommended_expert_checks',
          'completeness_score',
        ],
      },
    },
  });

  const rawText = (response.text ?? '{}').trim();
  return JSON.parse(rawText) as CropIncident['report'];
}
