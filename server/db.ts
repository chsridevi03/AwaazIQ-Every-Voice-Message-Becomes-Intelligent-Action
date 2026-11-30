import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dbPath = process.env.DATABASE_PATH || path.resolve(process.cwd(), 'data', 'awaaziq.db');
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS farmers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      village TEXT NOT NULL,
      mandal TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      primary_language TEXT NOT NULL,
      fpo_name TEXT NOT NULL,
      acreage REAL NOT NULL,
      crops_json TEXT NOT NULL,
      consent_audio_storage INTEGER NOT NULL DEFAULT 1,
      consent_expert_sharing INTEGER NOT NULL DEFAULT 1,
      consent_updated_at TEXT NOT NULL,
      avatar_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      farmer_id TEXT NOT NULL,
      language_code TEXT NOT NULL,
      language_label TEXT NOT NULL,
      audio_duration_sec INTEGER NOT NULL DEFAULT 0,
      audio_mime_type TEXT NOT NULL DEFAULT 'audio/webm',
      transcript_original TEXT NOT NULL,
      transcript_english TEXT NOT NULL,
      extraction_confidence REAL NOT NULL DEFAULT 0.9,
      user_corrected INTEGER NOT NULL DEFAULT 0,
      correction_notes TEXT,
      consent_verified INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS crop_incidents (
      id TEXT PRIMARY KEY,
      farmer_id TEXT NOT NULL,
      title TEXT NOT NULL,
      crop_name TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL,
      summary TEXT NOT NULL,
      delta_analysis TEXT NOT NULL,
      report_json TEXT NOT NULL,
      expert_status TEXT NOT NULL DEFAULT 'pending',
      expert_notes TEXT,
      expert_recommendation TEXT,
      expert_name TEXT,
      reviewed_at TEXT,
      sample_image_url TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS extracted_entities (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      farmer_id TEXT NOT NULL,
      incident_id TEXT,
      entity_type TEXT NOT NULL,
      label TEXT NOT NULL,
      canonical_value TEXT NOT NULL,
      original_phrase TEXT NOT NULL,
      unit TEXT,
      confidence REAL NOT NULL DEFAULT 0.9,
      user_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
      FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE,
      FOREIGN KEY (incident_id) REFERENCES crop_incidents(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS graph_nodes (
      id TEXT PRIMARY KEY,
      farmer_id TEXT NOT NULL,
      node_type TEXT NOT NULL,
      label TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      first_seen TEXT NOT NULL,
      last_seen TEXT NOT NULL,
      mention_count INTEGER NOT NULL DEFAULT 1,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS graph_edges (
      id TEXT PRIMARY KEY,
      farmer_id TEXT NOT NULL,
      source_id TEXT NOT NULL,
      target_id TEXT NOT NULL,
      relation TEXT NOT NULL,
      weight INTEGER NOT NULL DEFAULT 1,
      evidence_conversation_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE,
      FOREIGN KEY (source_id) REFERENCES graph_nodes(id) ON DELETE CASCADE,
      FOREIGN KEY (target_id) REFERENCES graph_nodes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS follow_up_questions (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL,
      farmer_id TEXT NOT NULL,
      conversation_id TEXT,
      question_local TEXT NOT NULL,
      question_english TEXT NOT NULL,
      missing_field TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      answer_text TEXT,
      answered_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (incident_id) REFERENCES crop_incidents(id) ON DELETE CASCADE,
      FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS feedback_logs (
      id TEXT PRIMARY KEY,
      farmer_id TEXT NOT NULL,
      incident_id TEXT,
      rating TEXT NOT NULL,
      comment TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (farmer_id) REFERENCES farmers(id) ON DELETE CASCADE
    );
  `);

  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM farmers').get() as { cnt: number };
  if (countRow.cnt === 0) {
    seedPilotData();
  }
}

function seedPilotData(): void {
  const insertFarmer = db.prepare(`
    INSERT INTO farmers (id, name, village, mandal, district, state, primary_language, fpo_name, acreage, crops_json, consent_audio_storage, consent_expert_sharing, consent_updated_at, avatar_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertFarmer.run(
    'farmer-ramesh',
    'Ramesh Naidu',
    'Angalakuduru',
    'Tenali',
    'Guntur',
    'Andhra Pradesh',
    'te',
    'Tenali Rythu Mithra FPO',
    3.5,
    JSON.stringify(['Sona Masoori Paddy', 'Black Gram']),
    1,
    1,
    '2026-11-24T07:30:00Z',
    '/src/assets/images/avatar_farmer_ramesh_1796056451249.jpg'
  );

  insertFarmer.run(
    'farmer-sujatha',
    'Sujatha Reddy',
    'Nandigama',
    'Nandigama',
    'NTR District',
    'Andhra Pradesh',
    'te',
    'Krishna Delta Chilli Collective',
    2.2,
    JSON.stringify(['Guntur Teja Chilli', 'Cotton']),
    1,
    1,
    '2026-11-25T09:15:00Z',
    '/src/assets/images/farmer_rice_paddy_ap_1796056449881.jpg'
  );

  insertFarmer.run(
    'farmer-mahesh',
    'Mahesh Verma',
    'Adoni',
    'Adoni',
    'Kurnool',
    'Andhra Pradesh',
    'hi',
    'Rayalaseema Dryland FPO',
    4.8,
    JSON.stringify(['Bt Cotton', 'Groundnut']),
    1,
    1,
    '2026-11-26T10:00:00Z',
    '/src/assets/images/avatar_farmer_ramesh_1796056451249.jpg'
  );

  const insertConv = db.prepare(`
    INSERT INTO conversations (id, farmer_id, language_code, language_label, audio_duration_sec, audio_mime_type, transcript_original, transcript_english, extraction_confidence, user_corrected, correction_notes, consent_verified, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertConv.run(
    'conv-r1',
    'farmer-ramesh',
    'te',
    'Telugu (తెలుగు)',
    22,
    'audio/webm',
    'నమస్కారం అండీ, నా పడమర పొలం ప్లాట్ B లో సోనా మసూరి వరి నాటి 40 రోజులైంది. నిన్న రాత్రి సుమారు 65 మిల్లీమీటర్ల భారీ వర్షం పడింది, పొలంలో నీరు నిలిచిపోయింది.',
    'Hello sir, it has been 40 days since transplanting Sona Masoori paddy in my west field Plot B. Last night there was heavy rainfall of around 65 mm, and water has stagnated in the field.',
    0.94,
    0,
    null,
    1,
    '2026-11-24T08:10:00Z'
  );

  insertConv.run(
    'conv-r2',
    'farmer-ramesh',
    'te',
    'Telugu (తెలుగు)',
    27,
    'audio/webm',
    'అయ్యా, వర్షం తగ్గి 3 రోజులయ్యాక ఈ రోజు ఉదయం ప్లాట్ B లో వరి ఆకుల మీద గోధుమ రంగు మచ్చలు, పసుపు అంచులు కనిపిస్తున్నాయి. దాదాపు అర ఎకరంలో మొక్కలు వాడిపోతున్నాయి.',
    'Sir, 3 days after the rain stopped, this morning I see brown spindle-shaped spots with yellow margins on the paddy leaves in Plot B. Plants in roughly 0.5 acres are showing stress.',
    0.91,
    1,
    'Farmer corrected affected area from 0.25 acres to 0.5 acres',
    1,
    '2026-11-27T07:45:00Z'
  );

  insertConv.run(
    'conv-r3',
    'farmer-ramesh',
    'te',
    'Telugu (తెలుగు)',
    19,
    'audio/webm',
    'నిన్న యూరియా 20 కిలోలు చల్లాను కానీ ఈ రోజు ఆకు మచ్చలు ప్లాట్ B లో 35 శాతం మేర పెరిగినట్లు ఉన్నాయి. త్వరగా సలహా ఇవ్వండి.',
    'Yesterday I broadcasted 20 kg of Urea, but today the leaf spots appear to have spread across about 35% of Plot B. Please advise urgently.',
    0.93,
    0,
    null,
    1,
    '2026-11-29T06:50:00Z'
  );

  insertConv.run(
    'conv-s1',
    'farmer-sujatha',
    'te',
    'Telugu (తెలుగు)',
    24,
    'audio/webm',
    'నందిగామ తూర్పు పొలంలో గుంటూరు తేజ మిర్చి ఆకులు పైకి ముడుచుకుంటున్నాయి. గత వారం పొడి వాతావరణం వల్ల తెల్ల దోమ, తామర పురుగులు ఎక్కువగా కనిపిస్తున్నాయి.',
    'In my Nandigama east field, Guntur Teja chilli leaves are curling upwards. After dry weather last week, whiteflies and thrips are heavily visible.',
    0.92,
    0,
    null,
    1,
    '2026-11-28T09:20:00Z'
  );

  insertConv.run(
    'conv-m1',
    'farmer-mahesh',
    'hi',
    'Hindi (हिन्दी)',
    25,
    'audio/webm',
    'नमस्ते, अदोनी के दक्षिण खेत में बीटी कपास के टिंडों में छेद दिख रहे हैं। तीन दिन पहले हल्की बारिश के बाद गुलाबी सुंडी का प्रकोप बढ़ गया है।',
    'Hello, in the south field in Adoni, holes are visible in Bt Cotton bolls. After light rain three days ago, pink bollworm infestation has increased.',
    0.89,
    0,
    null,
    1,
    '2026-11-28T11:05:00Z'
  );

  const insertIncident = db.prepare(`
    INSERT INTO crop_incidents (id, farmer_id, title, crop_name, severity, status, summary, delta_analysis, report_json, expert_status, expert_notes, expert_recommendation, expert_name, reviewed_at, sample_image_url, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertIncident.run(
    'inc-ramesh-blast',
    'farmer-ramesh',
    'Suspected Paddy Leaf Blast & Excess Nitrogen Progression',
    'Sona Masoori Paddy',
    'high',
    'follow_up_needed',
    'Multi-day progression in Plot B (Tenali): 65mm heavy rainfall and standing water on Nov 24 were followed by brown spindle leaf spots across 0.5 acres on Nov 27. Spot incidence accelerated to ~35% coverage after 20 kg Urea application on Nov 28.',
    'Escalated from initial waterlogging (Nov 24) to 0.5 acre leaf spotting (Nov 27) and 35% plot spread within 24h of Urea top-dressing (Nov 29).',
    JSON.stringify({
      summary: 'High-priority fungal foliar infection pattern (consistent with Rice Leaf Blast / Magnaporthe oryzae) triggered by prolonged leaf wetness after 65mm rainfall and exacerbated by 20 kg Urea nitrogen application.',
      symptoms_observed: [
        'Brown spindle-shaped spots with yellow halos on paddy leaves',
        'Localized wilting/stress across 0.5 acres in Plot B',
        'Rapid foliar spread from initial patch to 35% of Plot B'
      ],
      weather_and_field_context: '65 mm heavy rainfall recorded on 2026-11-24 with poor drainage in West Field Plot B (40-day tillering stage).',
      timeline_progression: [
        'Nov 24: 65 mm rainfall caused water stagnation in 40-day Sona Masoori Paddy (Plot B).',
        'Nov 27: Brown spots with yellow margins observed across 0.5 acres (verified by farmer).',
        'Nov 28–29: 20 kg Urea applied; lesion spread expanded to ~35% of plot.'
      ],
      suspected_causes: [
        'Rice Leaf Blast triggered by high humidity and standing water',
        'Excess nitrogen top-dressing (20 kg Urea) accelerating lesion susceptibility'
      ],
      recommended_expert_checks: [
        'Confirm diamond/spindle lesions on upper leaves and check collar/neck nodes',
        'Verify drainage outlet clearance in Plot B before fungicide spray',
        'Evaluate Tricyclazole 75% WP dosage based on exact plot acreage'
      ],
      completeness_score: 88
    }),
    'pending',
    'Flagged from Voice Context Graph correlation between 65mm rain and Urea top-dressing.',
    null,
    'Dr. Lakshmi Devi (AO, Tenali)',
    null,
    '/src/assets/images/crop_leaf_blast_sample_1796056451457.jpg',
    '2026-11-24T08:10:00Z',
    '2026-11-29T06:50:00Z'
  );

  insertIncident.run(
    'inc-sujatha-chilli',
    'farmer-sujatha',
    'Guntur Teja Chilli Upward Leaf Curl & Thrips Infestation',
    'Guntur Teja Chilli',
    'moderate',
    'under_review',
    'Nandigama east field showing upward leaf curling alongside heavy whitefly and thrips vector pressure after a dry spell.',
    'Initial report logged on Nov 28; linked dry spell weather node with sucking pest complex.',
    JSON.stringify({
      summary: 'Upward leaf curling and sucking pest buildup (thrips and whiteflies) in Guntur Teja Chilli following dry weather conditions.',
      symptoms_observed: ['Upward leaf curling', 'Visible thrips and whiteflies on tender shoots'],
      weather_and_field_context: 'Dry warm spell over past 7 days in Nandigama East Field.',
      timeline_progression: ['Nov 28: Upward curling and vector infestation reported in Telugu voice note.'],
      suspected_causes: ['Chilli thrips (Scirtothrips dorsalis) feeding damage', 'Potential Begomovirus / Leaf Curl Virus vector risk'],
      recommended_expert_checks: ['Inspect undersides of leaves for thrips count per shoot', 'Install yellow/blue sticky traps and assess Imidacloprid/Spinosad rotation'],
      completeness_score: 79
    }),
    'action_issued',
    'Reviewed voice log and entity graph. Classic dry-spell thrips flare-up.',
    'Suspend synthetic pyrethroids. Install 10 yellow sticky traps/acre and spray Fipronil 5% SC @ 2 ml/L or Spinosad 45% SC @ 0.3 ml/L in evening hours.',
    'Dr. Lakshmi Devi (AO, Guntur)',
    '2026-11-29T04:15:00Z',
    null,
    '2026-11-28T09:20:00Z',
    '2026-11-29T04:15:00Z'
  );

  insertIncident.run(
    'inc-mahesh-cotton',
    'farmer-mahesh',
    'Bt Cotton Pink Bollworm Activity After Light Rain',
    'Bt Cotton',
    'high',
    'open',
    'South field in Adoni showing boll entry holes and pink bollworm pressure rising after light rainfall 3 days prior.',
    'Initial Hindi voice report connected rainfall trigger with boll damage.',
    JSON.stringify({
      summary: 'Pink bollworm larval entry holes observed in Bt Cotton bolls in Adoni South Field following recent light rainfall.',
      symptoms_observed: ['Boll entry holes', 'Pink bollworm infestation increasing'],
      weather_and_field_context: 'Light rainfall 3 days prior in Adoni, Kurnool District.',
      timeline_progression: ['Nov 25: Light rainfall reported.', 'Nov 28: Boll holes and rising pink bollworm observed.'],
      suspected_causes: ['Late-season Pink Bollworm (Pectinophora gossypiella) emergence'],
      recommended_expert_checks: ['Check pheromone trap catch count (>8 moths/trap/night threshold)', 'Sample 20 green bolls for live larvae count'],
      completeness_score: 74
    }),
    'pending',
    null,
    null,
    null,
    null,
    null,
    '2026-11-28T11:05:00Z',
    '2026-11-28T11:05:00Z'
  );

  const insertEntity = db.prepare(`
    INSERT INTO extracted_entities (id, conversation_id, farmer_id, incident_id, entity_type, label, canonical_value, original_phrase, unit, confidence, user_verified, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const rameshEntities: Array<[string, string, string, string, string, string, string | null, number, number, string]> = [
    ['ent-1', 'conv-r1', 'crop', 'Sona Masoori Paddy', 'Sona Masoori Paddy', 'సోనా మసూరి వరి', null, 0.98, 1, '2026-11-24T08:10:00Z'],
    ['ent-2', 'conv-r1', 'location', 'West Field · Plot B', 'Plot B (West Field)', 'పడమర పొలం ప్లాట్ B', null, 0.96, 1, '2026-11-24T08:10:00Z'],
    ['ent-3', 'conv-r1', 'stage', '40 Days Post-Transplant', '40 days', 'నాటి 40 రోజులైంది', 'days', 0.93, 0, '2026-11-24T08:10:00Z'],
    ['ent-4', 'conv-r1', 'rainfall', '65 mm Heavy Rainfall', '65', '65 మిల్లీమీటర్ల భారీ వర్షం', 'mm', 0.95, 1, '2026-11-24T08:10:00Z'],
    ['ent-5', 'conv-r2', 'symptom', 'Brown Leaf Spots & Yellow Margins', 'Brown spindle leaf spots', 'గోధుమ రంగు మచ్చలు, పసుపు అంచులు', null, 0.94, 1, '2026-11-27T07:45:00Z'],
    ['ent-6', 'conv-r2', 'quantity', '0.5 Acres Affected', '0.5', 'అర ఎకరంలో', 'acres', 0.99, 1, '2026-11-27T07:45:00Z'],
    ['ent-7', 'conv-r3', 'treatment', '20 kg Urea Broadcasted', 'Urea 20 kg', 'యూరియా 20 కిలోలు', 'kg', 0.96, 0, '2026-11-29T06:50:00Z'],
    ['ent-8', 'conv-r3', 'quantity', '35% Plot Coverage Spread', '35', '35 శాతం మేర', '%', 0.91, 0, '2026-11-29T06:50:00Z']
  ];

  for (const e of rameshEntities) {
    insertEntity.run(e[0], e[1], 'farmer-ramesh', 'inc-ramesh-blast', e[2], e[3], e[4], e[5], e[6], e[7], e[8], e[9]);
  }

  insertEntity.run('ent-9', 'conv-s1', 'farmer-sujatha', 'inc-sujatha-chilli', 'crop', 'Guntur Teja Chilli', 'Guntur Teja Chilli', 'గుంటూరు తేజ మిర్చి', null, 0.96, 1, '2026-11-28T09:20:00Z');
  insertEntity.run('ent-10', 'conv-s1', 'farmer-sujatha', 'inc-sujatha-chilli', 'symptom', 'Upward Leaf Curl & Thrips', 'Upward leaf curling', 'ఆకులు పైకి ముడుచుకుంటున్నాయి', null, 0.92, 0, '2026-11-28T09:20:00Z');
  insertEntity.run('ent-11', 'conv-m1', 'farmer-mahesh', 'inc-mahesh-cotton', 'crop', 'Bt Cotton', 'Bt Cotton', 'बीटी कपास', null, 0.94, 0, '2026-11-28T11:05:00Z');
  insertEntity.run('ent-12', 'conv-m1', 'farmer-mahesh', 'inc-mahesh-cotton', 'symptom', 'Boll Holes (Pink Bollworm)', 'Pink bollworm boll holes', 'टिंडों में छेद', null, 0.90, 0, '2026-11-28T11:05:00Z');

  // Voice Context Graph Nodes & Edges for Ramesh Naidu (rich multi-conversation graph)
  const insertNode = db.prepare(`
    INSERT INTO graph_nodes (id, farmer_id, node_type, label, subtitle, first_seen, last_seen, mention_count, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const nodes: Array<[string, string, string, string, string, string, string, number]> = [
    ['gn-r-crop', 'farmer-ramesh', 'crop', 'Sona Masoori Paddy', '40-day tillering stage', '2026-11-24T08:10:00Z', '2026-11-29T06:50:00Z', 3],
    ['gn-r-loc', 'farmer-ramesh', 'location', 'West Field · Plot B', 'Tenali Mandal · 3.5 ac farm', '2026-11-24T08:10:00Z', '2026-11-29T06:50:00Z', 3],
    ['gn-r-rain', 'farmer-ramesh', 'weather', '65 mm Heavy Rain', 'Water stagnation on Nov 24', '2026-11-24T08:10:00Z', '2026-11-27T07:45:00Z', 2],
    ['gn-r-sym1', 'farmer-ramesh', 'symptom', 'Brown Leaf Spots', 'Yellow margins · 0.5 ac', '2026-11-27T07:45:00Z', '2026-11-29T06:50:00Z', 2],
    ['gn-r-treat', 'farmer-ramesh', 'treatment', '20 kg Urea Applied', 'Broadcasted Nov 28', '2026-11-29T06:50:00Z', '2026-11-29T06:50:00Z', 1],
    ['gn-r-sym2', 'farmer-ramesh', 'symptom', '35% Foliar Spread', 'Escalated within 24h', '2026-11-29T06:50:00Z', '2026-11-29T06:50:00Z', 1],
    ['gn-r-inc', 'farmer-ramesh', 'incident', 'Leaf Blast Incident', 'High severity · Needs review', '2026-11-24T08:10:00Z', '2026-11-29T06:50:00Z', 3],

    ['gn-s-crop', 'farmer-sujatha', 'crop', 'Guntur Teja Chilli', 'Nandigama East Field', '2026-11-28T09:20:00Z', '2026-11-28T09:20:00Z', 1],
    ['gn-s-weather', 'farmer-sujatha', 'weather', '7-Day Dry Spell', 'Low humidity conditions', '2026-11-28T09:20:00Z', '2026-11-28T09:20:00Z', 1],
    ['gn-s-sym', 'farmer-sujatha', 'symptom', 'Upward Leaf Curl', 'Whitefly & thrips vectors', '2026-11-28T09:20:00Z', '2026-11-28T09:20:00Z', 1],
    ['gn-s-inc', 'farmer-sujatha', 'incident', 'Chilli Thrips Incident', 'Advisory issued', '2026-11-28T09:20:00Z', '2026-11-29T04:15:00Z', 1],

    ['gn-m-crop', 'farmer-mahesh', 'crop', 'Bt Cotton', 'Adoni South Field', '2026-11-28T11:05:00Z', '2026-11-28T11:05:00Z', 1],
    ['gn-m-weather', 'farmer-mahesh', 'weather', 'Light Rain (Nov 25)', 'Post-rain emergence', '2026-11-28T11:05:00Z', '2026-11-28T11:05:00Z', 1],
    ['gn-m-sym', 'farmer-mahesh', 'symptom', 'Pink Bollworm Holes', 'Green boll entry damage', '2026-11-28T11:05:00Z', '2026-11-28T11:05:00Z', 1],
    ['gn-m-inc', 'farmer-mahesh', 'incident', 'Cotton Bollworm Alert', 'Open · High severity', '2026-11-28T11:05:00Z', '2026-11-28T11:05:00Z', 1]
  ];

  for (const n of nodes) {
    insertNode.run(n[0], n[1], n[2], n[3], n[4], n[5], n[6], n[7], '{}');
  }

  const insertEdge = db.prepare(`
    INSERT INTO graph_edges (id, farmer_id, source_id, target_id, relation, weight, evidence_conversation_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const edges: Array<[string, string, string, string, string, number, string, string]> = [
    ['ge-1', 'farmer-ramesh', 'gn-r-crop', 'gn-r-loc', 'GROWN_AT', 3, 'conv-r1', '2026-11-24T08:10:00Z'],
    ['ge-2', 'farmer-ramesh', 'gn-r-rain', 'gn-r-loc', 'FLOODED', 2, 'conv-r1', '2026-11-24T08:10:00Z'],
    ['ge-3', 'farmer-ramesh', 'gn-r-rain', 'gn-r-sym1', 'TRIGGERED', 2, 'conv-r2', '2026-11-27T07:45:00Z'],
    ['ge-4', 'farmer-ramesh', 'gn-r-crop', 'gn-r-sym1', 'EXHIBITS', 2, 'conv-r2', '2026-11-27T07:45:00Z'],
    ['ge-5', 'farmer-ramesh', 'gn-r-treat', 'gn-r-sym2', 'ACCELERATED', 1, 'conv-r3', '2026-11-29T06:50:00Z'],
    ['ge-6', 'farmer-ramesh', 'gn-r-sym1', 'gn-r-sym2', 'PROGRESSED_TO', 1, 'conv-r3', '2026-11-29T06:50:00Z'],
    ['ge-7', 'farmer-ramesh', 'gn-r-sym2', 'gn-r-inc', 'PART_OF', 3, 'conv-r3', '2026-11-29T06:50:00Z'],

    ['ge-8', 'farmer-sujatha', 'gn-s-weather', 'gn-s-sym', 'TRIGGERED', 1, 'conv-s1', '2026-11-28T09:20:00Z'],
    ['ge-9', 'farmer-sujatha', 'gn-s-crop', 'gn-s-sym', 'EXHIBITS', 1, 'conv-s1', '2026-11-28T09:20:00Z'],
    ['ge-10', 'farmer-sujatha', 'gn-s-sym', 'gn-s-inc', 'PART_OF', 1, 'conv-s1', '2026-11-28T09:20:00Z'],

    ['ge-11', 'farmer-mahesh', 'gn-m-weather', 'gn-m-sym', 'PRECEDED', 1, 'conv-m1', '2026-11-28T11:05:00Z'],
    ['ge-12', 'farmer-mahesh', 'gn-m-crop', 'gn-m-sym', 'EXHIBITS', 1, 'conv-m1', '2026-11-28T11:05:00Z'],
    ['ge-13', 'farmer-mahesh', 'gn-m-sym', 'gn-m-inc', 'PART_OF', 1, 'conv-m1', '2026-11-28T11:05:00Z']
  ];

  for (const e of edges) {
    insertEdge.run(e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7]);
  }

  const insertFollowUp = db.prepare(`
    INSERT INTO follow_up_questions (id, incident_id, farmer_id, conversation_id, question_local, question_english, missing_field, status, answer_text, answered_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertFollowUp.run(
    'fu-r1',
    'inc-ramesh-blast',
    'farmer-ramesh',
    'conv-r3',
    'ప్లాట్ B నుండి నిలిచిన వర్షపు నీరు పూర్తిగా బయటకు పోయిందా? ఇంకా నీరు నిలిచి ఉంటే ఎంత లోతు ఉంది?',
    'Has the stagnant rainwater been completely drained from Plot B, or is standing water still present?',
    'drainage_status',
    'pending',
    null,
    null,
    '2026-11-29T06:51:00Z'
  );

  insertFollowUp.run(
    'fu-r2',
    'inc-ramesh-blast',
    'farmer-ramesh',
    'conv-r3',
    'ఈ సీజన్‌లో ఇంతకు ముందు ఏదైనా ఫంగిసైడ్ (మందు) స్ప్రే చేశారా? చేసి ఉంటే పేరు చెప్పగలరా?',
    'Have you sprayed any fungicide earlier this season on Plot B? If yes, which product?',
    'prior_fungicide_history',
    'pending',
    null,
    null,
    '2026-11-29T06:51:00Z'
  );

  insertFollowUp.run(
    'fu-m1',
    'inc-mahesh-cotton',
    'farmer-mahesh',
    'conv-m1',
    'क्या आपके दक्षिण खेत में फेरोमोन ट्रैप लगे हैं? प्रति रात कितने पतंगे दिख रहे हैं?',
    'Are pheromone traps installed in your South Field, and roughly how many moths are caught per night?',
    'trap_monitoring_count',
    'pending',
    null,
    null,
    '2026-11-28T11:06:00Z'
  );

  const insertFeedback = db.prepare(`
    INSERT INTO feedback_logs (id, farmer_id, incident_id, rating, comment, actor_role, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertFeedback.run('fb-1', 'farmer-ramesh', 'inc-ramesh-blast', 'positive', 'Telugu voice recording understood rainfall and Urea details accurately without repeating.', 'farmer', '2026-11-29T07:05:00Z');
  insertFeedback.run('fb-2', 'farmer-sujatha', 'inc-sujatha-chilli', 'positive', 'Got chilli advisory quickly in clear Telugu audio.', 'farmer', '2026-11-29T05:00:00Z');
  insertFeedback.run('fb-3', 'farmer-sujatha', 'inc-sujatha-chilli', 'positive', 'Structured report saved ~12 minutes of field phone follow-up.', 'expert', '2026-11-29T04:20:00Z');
}
