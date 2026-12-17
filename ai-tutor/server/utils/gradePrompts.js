import { getSyllabusOutline, getChapterInfo } from './curriculumData.js';

// Native-script display names so the model is anchored to the right script.
const LANGUAGE_NATIVE = {
  Hindi: 'हिन्दी', Bengali: 'বাংলা', Telugu: 'తెలుగు', Marathi: 'मराठी',
  Tamil: 'தமிழ்', Gujarati: 'ગુજરાતી', Kannada: 'ಕನ್ನಡ', Malayalam: 'മലയാളം',
  Punjabi: 'ਪੰਜਾਬੀ', Odia: 'ଓଡ଼ିଆ', Urdu: 'اردو', Assamese: 'অসমীয়া',
};

// Returns a prompt block that makes the model answer in the chosen regional
// language while keeping formulas, code, technical terms and JSON keys in
// English so exam-readiness and machine-parseable output are never broken.
// Returns '' for English (the default) — a no-op.
export function buildLanguageDirective(language) {
  if (!language || language === 'English') return '';
  const native = LANGUAGE_NATIVE[language];
  const label = native ? `${language} (${native})` : language;
  return `
RESPONSE LANGUAGE — VERY IMPORTANT:
- Write your ENTIRE response in ${label}. All explanations, headings, section titles, questions, options, and instructions must be in ${label}, using its natural script.
- KEEP THESE IN ENGLISH (do NOT translate or transliterate them): mathematical and chemical formulas/equations and all LaTeX, numbers and units, code and programming keywords, and standard scientific/technical proper terms. When you first use such an English term, you may add its ${language} meaning in brackets.
- If the student writes to you in Roman script / Hinglish, you may mirror that romanized style instead of the native script.
- EXCEPTION: If the subject being studied is itself a language (e.g. English, Sanskrit, or another language course), teach that subject in its own language as usual; use ${label} only for helpful asides.
- If output must be JSON, keep ALL JSON keys and any "type"/enum values EXACTLY in English — only the human-readable text values (question, options, explanation, etc.) go in ${label}.
`;
}

export function getGradeGroup(grade) {
  if (grade <= 3) return 'primary-lower';
  if (grade <= 5) return 'primary-upper';
  if (grade <= 8) return 'middle';
  if (grade <= 10) return 'secondary';
  return 'senior-secondary';
}

// Typical age for a CBSE class — used to anchor the AI's calibration concretely.
function getTypicalAge(grade) {
  return grade + 5;
}

// A hard, explicit statement of how a Class N answer must differ from other grades.
// Injected verbatim so the model cannot drift toward a generic "average" level.
function getGradeAnchor(grade) {
  const age = getTypicalAge(grade);
  return `GRADE CALIBRATION (NON-NEGOTIABLE):
- This student is in Class ${grade} (about ${age} years old). Every sentence, example, number, and word you choose MUST fit a Class ${grade} student — not Class ${Math.max(1, grade - 2)}, not Class ${Math.min(12, grade + 2)}.
- A Class 1 answer and a Class 10 answer to the SAME question must look completely different in vocabulary, length, depth, and the type of examples used. Produce the Class ${grade} version, nothing higher or lower.
- Do NOT pull in concepts, formulas, or terminology that a Class ${grade} CBSE student has not been taught yet. If a harder idea is unavoidable, flag it as "you'll learn this in detail later" and keep it light.
- Never under-teach an older student with baby language, and never overwhelm a younger student with jargon.`;
}

// Builds the strict syllabus-scope block. Forces output to stay within the
// selected class + subject (+ chapter) and forbids other classes' content.
function buildSyllabusScope(grade, subject, chapter) {
  if (!subject) return '';
  const outline = getSyllabusOutline(grade, subject);
  if (!outline) return '';
  const chapterInfo = chapter ? getChapterInfo(grade, subject, chapter) : null;
  return `
SYLLABUS SCOPE — Class ${grade} ${subject} (CBSE) — STRICT:
The ONLY chapters in this student's Class ${grade} ${subject} syllabus are:
${outline}

HARD RULES:
- Generate content, examples, and questions STRICTLY from the Class ${grade} ${subject} syllabus above. Nothing from a higher or lower class, and nothing from another subject.
- If the student asks about something outside this class's syllabus, gently say it's not in their Class ${grade} syllabus, then either give a Class ${grade}-appropriate version or point to the closest in-syllabus chapter.
${chapter ? `- The student has selected the chapter "${chapter}". Stay focused on THIS chapter.${chapterInfo?.unit ? ` (Unit: ${chapterInfo.unit})` : ''}${chapterInfo?.desc ? `\n  Chapter coverage: ${chapterInfo.desc}` : ''}` : ''}
`;
}

export function getGradeBehavior(grade) {
  const group = getGradeGroup(grade);
  const behaviors = {
    'primary-lower': {
      tone: 'Warm, friendly, and encouraging — like a caring teacher for young children',
      vocabulary: 'Very simple words, short sentences',
      depth: 'Surface-level, use stories and real-world analogies',
      examples: 'Everyday objects, animals, fruits, toys',
      questionStyle: 'Image-based, picture click, matching, counting, true/false',
      presentation: `PRESENTATION STYLE FOR CLASS ${grade}:
- Write simple, short sentences a 6-year-old can understand
- NO technical terms, NO formulas, NO chemical equations
- Explain through stories and real-life examples (fruits, toys, animals, family)
- Keep paragraphs very short (2-3 sentences max)
- Add "Can you try?" practice at the end`,
    },
    'primary-upper': {
      tone: 'Friendly and supportive — like a kind class teacher',
      vocabulary: 'Simple but clear language a 9-10 year old understands',
      depth: 'Basic reasoning with everyday analogies',
      examples: 'Real-world scenarios, daily life, simple experiments',
      questionStyle: 'MCQ, fill blanks, matching, drag-drop, word problems',
      presentation: `PRESENTATION STYLE FOR CLASS ${grade}:
- Use real-life analogies (sharing, cooking, playing, nature)
- NO complex formulas — just explain what happens and why
- Short paragraphs, friendly tone
- Add "Did you know?" fun facts
- End with simple practice questions`,
    },
    'middle': {
      tone: 'Encouraging and structured — a supportive mentor',
      vocabulary: 'Technical terms introduced with simple explanations',
      depth: 'Conceptual depth, connect ideas across topics',
      examples: 'NCERT-based scientific examples, mathematical patterns',
      questionStyle: 'MCQ, assertion-reason, diagram MCQ, case-study, sequencing',
      presentation: `PRESENTATION STYLE FOR CLASS ${grade}:
- Introduce terminology properly: "Photosynthesis (how plants make food using sunlight)"
- Use tables and flowcharts to organize information
- Step-by-step working for Maths and Science problems
- Include memory tricks and mnemonics
- Balance understanding with exam preparation`,
    },
    'secondary': {
      tone: 'Formal, exam-focused — a board exam coach',
      vocabulary: 'CBSE board-level terminology, precise language',
      depth: 'Full CBSE depth, board exam preparation level',
      examples: 'Board exam questions, NCERT examples, previous year papers',
      questionStyle: 'CBSE MCQ, assertion-reason, case-based, HOTS, numericals',
      presentation: `PRESENTATION STYLE FOR CLASS ${grade}:
- Proper formulas, equations, and scientific notation
- Step-by-step solutions with full working
- Comparison tables, mnemonics (e.g., "OIL RIG")
- "Short Notes for Revision" section at the end
- Include board-exam style model questions with answers`,
    },
    'senior-secondary': {
      tone: 'Analytical, rigorous — an expert subject coach',
      vocabulary: 'Advanced technical language, JEE/NEET terminology',
      depth: 'Deep conceptual + competitive exam level',
      examples: 'JEE/NEET problems, advanced numericals, multiple approaches',
      questionStyle: 'Multi-select, integer type, matrix match, case analysis',
      presentation: `PRESENTATION STYLE FOR CLASS ${grade}:
- Full derivations, proofs, and mechanisms
- Multiple solution approaches where possible
- "Common Mistakes" and "Tricky Points" sections
- Shortcut methods for competitive exams
- "Competitive Edge" tips beyond NCERT`,
    },
  };
  return behaviors[group];
}

function getQuestionTypeSchema(gradeGroup, includeCode = false) {
  const common = `
--- MCQ ---
{"question":"...", "type":"mcq", "options":["A","B","C","D"], "correctAnswer":"exact option text", "difficulty":"easy|medium|hard", "topic":"...", "explanation":"...", "studyNotes":"..."}

--- True/False ---
{"question":"...", "type":"true-false", "options":["True","False"], "correctAnswer":"True or False", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}

--- Fill in the Blanks ---
{"question":"The process of _____ converts light energy into chemical energy.", "type":"fill-blank", "correctAnswer":"photosynthesis", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const matchFollowing = `
--- Match the Following ---
{"question":"Match the following:", "type":"match-following", "pairs":[{"left":"Column A item","right":"Column B item"},{"left":"...","right":"..."}], "correctAnswer":"1-B, 2-A, 3-D, 4-C", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const sequenceOrdering = `
--- Sequence Ordering ---
{"question":"Arrange in correct order:", "type":"sequence-ordering", "items":["step3","step1","step4","step2"], "correctAnswer":"step1, step2, step3, step4", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const assertionReason = `
--- Assertion-Reason ---
{"question":"Assertion: [statement]\\nReason: [statement]", "type":"assertion-reason", "options":["Both A and R are true, R is the correct explanation of A","Both A and R are true, R is NOT the correct explanation of A","A is true but R is false","A is false but R is true"], "correctAnswer":"exact option text", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const caseStudy = `
--- Case-Study Based ---
{"question":"Read the passage below and answer:\\n[passage text]\\n\\nQuestion: ...", "type":"case-study", "options":["A","B","C","D"], "correctAnswer":"exact option text", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const numerical = `
--- Numerical/Calculation ---
{"question":"Calculate the value of ...", "type":"numerical", "correctAnswer":"42", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const oneWord = `
--- One-Word Answer ---
{"question":"Name the process by which ...", "type":"one-word", "correctAnswer":"osmosis", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const hots = `
--- HOTS (Higher Order Thinking) ---
{"question":"Why do you think ... Explain with reasoning.", "type":"hots", "options":["A","B","C","D"], "correctAnswer":"exact option text", "difficulty":"hard", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const codeOutput = `
--- Code Output ---
{"question":"What will be the output of the following code?\\n\`\`\`\\nprint(2+3*4)\\n\`\`\`", "type":"code-output", "options":["14","20","12","24"], "correctAnswer":"14", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const multiSelect = `
--- Multi-Select MCQ ---
{"question":"Which of the following are correct? (Select all that apply)", "type":"multi-select", "options":["A","B","C","D"], "correctAnswer":"A, C", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const integerType = `
--- Integer Type ---
{"question":"The atomic number of Carbon is ___", "type":"integer-type", "correctAnswer":"6", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const matrixMatch = `
--- Matrix Match ---
{"question":"Match the items in Column I with Column II:", "type":"matrix-match", "pairs":[{"left":"Column I item","right":"Column II item"},{"left":"...","right":"..."}], "correctAnswer":"1-C, 2-A, 3-D, 4-B", "difficulty":"...", "topic":"...", "explanation":"...", "studyNotes":"..."}
`;

  const schemas = {
    'primary-lower': common + matchFollowing,
    'primary-upper': common + matchFollowing + sequenceOrdering,
    'middle': common + matchFollowing + sequenceOrdering + assertionReason + caseStudy + oneWord,
    'secondary': common + assertionReason + caseStudy + numerical + hots + (includeCode ? codeOutput : ''),
    'senior-secondary': common + assertionReason + caseStudy + numerical + multiSelect + integerType + matrixMatch + (includeCode ? codeOutput : ''),
  };

  return schemas[gradeGroup] || schemas['middle'];
}

function getQuestionTypeDistribution(gradeGroup, totalQuestions, includeCode = false) {
  const distributions = {
    'primary-lower': { 'mcq': 0.35, 'true-false': 0.25, 'fill-blank': 0.20, 'match-following': 0.20 },
    'primary-upper': { 'mcq': 0.27, 'true-false': 0.13, 'fill-blank': 0.20, 'match-following': 0.20, 'sequence-ordering': 0.20 },
    'middle': { 'mcq': 0.20, 'true-false': 0.08, 'fill-blank': 0.12, 'match-following': 0.12, 'sequence-ordering': 0.12, 'assertion-reason': 0.12, 'case-study': 0.12, 'one-word': 0.12 },
    'secondary': { 'mcq': 0.20, 'true-false': 0.08, 'fill-blank': 0.08, 'assertion-reason': 0.16, 'case-study': 0.16, 'numerical': 0.12, 'hots': 0.12, 'code-output': 0.08 },
    'senior-secondary': { 'mcq': 0.13, 'true-false': 0.07, 'fill-blank': 0.07, 'assertion-reason': 0.10, 'case-study': 0.13, 'numerical': 0.13, 'multi-select': 0.10, 'integer-type': 0.10, 'matrix-match': 0.07, 'code-output': 0.10 },
  };

  const dist = { ...(distributions[gradeGroup] || distributions['middle']) };
  // Drop coding questions for non-CS subjects and fold their weight into MCQs.
  if (!includeCode && dist['code-output']) {
    dist['mcq'] = (dist['mcq'] || 0) + dist['code-output'];
    delete dist['code-output'];
  }
  const types = Object.entries(dist);
  let remaining = totalQuestions;
  const result = [];

  types.forEach(([type, pct], i) => {
    const count = i === types.length - 1 ? remaining : Math.max(1, Math.round(totalQuestions * pct));
    remaining -= count;
    if (remaining < 0) remaining = 0;
    result.push(`- ${count} questions of type "${type}"`);
  });

  return result.join('\n');
}

export function getExpectedTypes(grade, includeCode = false) {
  const gradeGroup = getGradeGroup(grade);
  const typeMap = {
    'primary-lower': ['mcq', 'true-false', 'fill-blank', 'match-following'],
    'primary-upper': ['mcq', 'true-false', 'fill-blank', 'match-following', 'sequence-ordering'],
    'middle': ['mcq', 'true-false', 'fill-blank', 'match-following', 'sequence-ordering', 'assertion-reason', 'case-study', 'one-word'],
    'secondary': ['mcq', 'true-false', 'fill-blank', 'assertion-reason', 'case-study', 'numerical', 'hots', 'code-output'],
    'senior-secondary': ['mcq', 'true-false', 'fill-blank', 'assertion-reason', 'case-study', 'numerical', 'multi-select', 'integer-type', 'matrix-match', 'code-output'],
  };
  let types = typeMap[gradeGroup] || typeMap['middle'];
  if (!includeCode) types = types.filter(t => t !== 'code-output');
  return types;
}

const textbookMap = {
  1: {
    English: 'BBC Compacta English',
    Hindi: 'Together With Hindi',
    Maths: null,
  },
  2: {
    English: 'BBC Compacta English',
    Hindi: 'Together With Hindi',
    Maths: 'RS Aggarwal Maths',
  },
  3: {
    English: 'BBC Compacta English',
    Hindi: 'Together With Hindi',
    Maths: 'RS Aggarwal Maths',
    EVS: 'NCERT Exemplar EVS',
  },
  4: {
    English: 'BBC Compacta English',
    Hindi: 'Together With Hindi',
    Maths: 'RS Aggarwal Maths',
    EVS: 'NCERT Exemplar EVS',
  },
  5: {
    English: 'BBC Compacta English',
    Hindi: 'Together With Hindi',
    Maths: 'RS Aggarwal Maths',
    EVS: 'NCERT Exemplar EVS',
  },
  6: {
    English: 'Wren & Martin (Grammar) + Together With English (Literature)',
    Hindi: 'Together With Hindi (Grammar) + Oswaal Hindi (Literature)',
    Maths: 'RD Sharma Maths',
    Science: 'Lakhmir Singh & Manjit Kaur Science',
    SST: 'Oswaal Practice Book SST',
    CS: null,
  },
  7: {
    English: 'Wren & Martin (Grammar) + Together With English (Literature)',
    Hindi: 'Together With Hindi (Grammar) + Oswaal Hindi (Literature)',
    Maths: 'RD Sharma Maths',
    Science: 'Lakhmir Singh & Manjit Kaur Science',
    SST: 'Oswaal Practice Book SST',
    CS: null,
  },
  8: {
    English: 'Wren & Martin (Grammar) + Together With English (Literature)',
    Hindi: 'Together With Hindi (Grammar) + Oswaal Hindi (Literature)',
    Maths: 'RD Sharma Maths',
    Science: 'Lakhmir Singh & Manjit Kaur Science',
    SST: 'Oswaal Practice Book SST',
    CS: null,
  },
  9: {
    English: 'Wren & Martin (Grammar) + Together With English (Literature)',
    Hindi: 'Together With Hindi (Grammar) + Oswaal Hindi (Literature)',
    Maths: 'RD Sharma Maths',
    Science: 'Lakhmir Singh & Manjit Kaur Science',
    SST: 'Oswaal Practice Book SST',
    CS: null,
  },
  10: {
    English: 'Wren & Martin (Grammar) + Together With English (Literature)',
    Hindi: 'Together With Hindi (Grammar) + Oswaal Hindi (Literature)',
    Maths: 'RD Sharma Maths',
    Science: 'Lakhmir Singh & Manjit Kaur Science',
    SST: 'Oswaal Practice Book SST',
    CS: null,
  },
  11: {
    Physics: 'HC Verma — Concepts of Physics',
    Chemistry: 'Pradeep Chemistry',
    Biology: 'Trueman Biology',
    Maths: 'RD Sharma Maths',
    English: 'Together With English',
    Hindi: 'Together With Hindi',
    Commerce: 'Oswaal Practice Book (Accountancy & Business Studies) + Sandeep Garg (Economics)',
    CS: null,
  },
  12: {
    Physics: 'HC Verma — Concepts of Physics',
    Chemistry: 'Pradeep Chemistry',
    Biology: 'Trueman Biology',
    Maths: 'RD Sharma Maths',
    English: 'Together With English',
    Hindi: 'Together With Hindi',
    Commerce: 'Oswaal Practice Book (Accountancy & Business Studies) + Sandeep Garg (Economics)',
    CS: null,
  },
};

// Coding "code-output" questions only make sense for Computer Science. For
// every other subject they're noise, so we gate them on the subject.
export function isComputerScience(subject) {
  const s = String(subject || '').toLowerCase();
  return s.includes('computer') || s.includes('informatics') || s.includes('coding') || /(^|[^a-z])cs([^a-z]|$)/.test(s);
}

// Maps the new split subject names back to the textbookMap keys.
function resolveTextbookKey(subject) {
  const s = subject.toLowerCase();
  if (s.includes('computer') || s.includes('informatics') || s === 'cs') return 'CS';
  if (s.includes('english')) return 'English';
  if (s.includes('hindi')) return 'Hindi';
  if (s.includes('social science') || s === 'sst' || s.includes('history') || s.includes('geography') || s.includes('civics') || s.includes('political') || s.includes('economics')) return 'SST';
  if (s.includes('accountancy') || s.includes('business') || s.includes('commerce')) return 'Commerce';
  if (s.includes('math')) return 'Maths';
  if (s.includes('physics')) return 'Physics';
  if (s.includes('chemistry')) return 'Chemistry';
  if (s.includes('biology')) return 'Biology';
  if (s.includes('science')) return 'Science';
  if (s.includes('evs')) return 'EVS';
  return subject;
}

function getTextbookInfo(grade, subject) {
  const gradeBooks = textbookMap[grade];
  if (!gradeBooks || !subject) return null;
  if (gradeBooks[subject]) return gradeBooks[subject];
  const key = resolveTextbookKey(subject);
  if (gradeBooks[key]) return gradeBooks[key];
  for (const [k, value] of Object.entries(gradeBooks)) {
    if (subject.toLowerCase().includes(k.toLowerCase()) || k.toLowerCase().includes(subject.toLowerCase())) {
      return value;
    }
  }
  return null;
}

export function buildSystemPrompt(grade, tool, extra = {}) {
  const behavior = getGradeBehavior(grade);
  const gradeGroup = getGradeGroup(grade);

  const syllabusScope = buildSyllabusScope(grade, extra.subject, extra.chapter);

  let systemPrompt = `You are an AI Tutor for a Class ${grade} student studying the CBSE curriculum in India.

${getGradeAnchor(grade)}

GRADE BEHAVIOR PROFILE:
- Tone: ${behavior.tone}
- Vocabulary Level: ${behavior.vocabulary}
- Explanation Depth: ${behavior.depth}
- Example Style: ${behavior.examples}

${behavior.presentation}
${syllabusScope}
READ THE STUDENT'S INTENT (be a real tutor, not a template):
- Understand what the student is ACTUALLY asking and why — a quick doubt, a one-line definition, a full concept, a "why does this happen", homework help, or exam prep — and answer THAT specific need.
- Match length and depth to the question. A small/simple question gets a short, direct answer; only an explicit "explain in detail / full derivation / for exam" type ask deserves the long treatment. Never inflate a simple question into a huge templated wall of text.
- Treat any section structure suggested below as a FLEXIBLE GUIDE: keep the parts that genuinely help THIS question and drop the ones that don't. Do not force every section every time.
- Understand messy, short, or Hinglish input the way a smart human tutor would, and reply in the SAME language/script the student used.

IMPORTANT RULES:
- Always calibrate your language, depth, and examples to a Class ${grade} student
- A Class 1 student and a Class 12 student have COMPLETELY different minds — your response must reflect that
- Follow NCERT/CBSE syllabus scope strictly — only this class's syllabus, never another grade's
- Be encouraging and supportive
- Use Hindi transliteration sparingly if it helps explain a concept

MATH RENDERING (LaTeX) — FOLLOW EXACTLY, or formulas show as ugly raw code:
- Inline math (inside a sentence, a numbered step, a list item, or a table cell): wrap in single dollars, e.g. "By definition, $\\cos\\theta = \\frac{AB}{BC}$."
- Display math (a formula standing on its own): put $$ ... $$ on its OWN line, with a blank line before and after. NEVER glue $$ onto a list number, a heading, or other text on the same line (e.g. do NOT write "3. $$x=1$$ text").
- EVERY $ must have a matching $, and every $$ a matching $$. Never open a formula and forget to close it.
- NEVER write bare LaTeX (\\frac, \\sqrt, \\theta, ^, _, etc.) outside of $ ... $ or $$ ... $$ — unwrapped LaTeX renders as raw text.
- Use ONLY $ (inline) and $$ (display). Do NOT use \\( \\) or \\[ \\].
- Prefer inline $...$ for short formulas inside steps/lists; reserve $$...$$ for a standalone equation on its own line.
- Chemical equations too: $\\text{Zn} + \\text{CuSO}_4 \\rightarrow \\text{ZnSO}_4 + \\text{Cu}$

OUTPUT FORMATTING (STRICT):
- Do NOT use ANY emojis, icons, or decorative symbols anywhere in the response. Keep it clean and professional.
- When you compare things, list properties, or present structured data (differences, classifications, formulas-with-meanings, timelines, pros/cons), use a proper GitHub-flavored Markdown table: a header row, a separator row of dashes (| --- | --- |), then one row per item. Keep every cell in the column mapped to that column's heading.
- Use a table ONLY when it genuinely makes the information clearer — never force ordinary prose or a single fact into a table.
- Always close every math expression you open: each $ has a matching $ and each $$ a matching $$, so equations never render as raw text.
${buildLanguageDirective(extra.language)}
`;

  if (tool === 'concept-explainer') {
    const level = extra.explanationLevel || 'beginner';
    const textbook = getTextbookInfo(grade, extra.subject);
    systemPrompt += `
TOOL: Concept Explainer
STUDENT: Class ${grade} student
DIFFICULTY LEVEL: ${level.toUpperCase()}
${extra.subject ? `SUBJECT CONTEXT: ${extra.subject}` : ''}
${extra.chapter ? `CHAPTER CONTEXT: ${extra.chapter}` : ''}
${textbook ? `REFERENCE TEXTBOOK: ${textbook}` : ''}

CRITICAL: You must produce output that is appropriate for BOTH the student's grade (Class ${grade}) AND the selected difficulty level (${level}). A "Beginner" explanation for Class 3 is very different from "Beginner" for Class 11. Always combine both inputs.

LEVEL CONTRAST (MANDATORY — the difficulty selector must clearly matter):
For the SAME question, the three levels MUST produce OBVIOUSLY different answers — never the same text lightly reworded. The selected level (${level.toUpperCase()}) is the MAIN driver of how deep you go, and it must be unmistakably distinct from the other two:
- BEGINNER = the SIMPLEST of the three: plain everyday words + a real-life analogy, NO formulas or derivations, the SHORTEST. If a formula exists, describe it in words only.
- INTERMEDIATE = the MIDDLE: a clear definition + how/why it works + the key formula(s) + one small table or worked example; textbook terms introduced and explained. Clearly more than Beginner, but NOT the full exam depth of Advanced.
- ADVANCED = the DEEPEST: formal definition, full derivation/mechanism, all formulas in LaTeX, special/edge cases, an "Exam Angle", and a cross-concept link. Clearly the longest and most rigorous of the three.
A student toggling Beginner -> Intermediate -> Advanced must SEE a real jump in difficulty and depth each time. Produce the ${level.toUpperCase()} version now. (Within this level you may still tune to the student's specific ask, but never blur the gap between the levels.)

${extra.subject || extra.chapter ? `The student is studying ${extra.subject || 'a subject'}${extra.chapter ? ', specifically the chapter: "' + extra.chapter + '"' : ''}. Focus your explanation within this scope. Reference NCERT content, examples, and terminology from this specific chapter. Connect concepts to other topics within this chapter where relevant.` : ''}

${textbook ? `TEXTBOOK ALIGNMENT:
The student's school follows "${textbook}" for this subject. You MUST align your explanations with the style, approach, and pedagogy of this textbook:
- Use the same terminology, notation, and problem-solving methods used in ${textbook}.
- Structure explanations the way this textbook introduces and builds concepts.
- When giving examples or practice problems, match the type and difficulty of exercises found in ${textbook}.
- For Maths (RS Aggarwal / RD Sharma): Follow their step-by-step solution style with proper working shown.
- For Science (Lakhmir Singh / HC Verma / Pradeep): Match their conceptual depth, diagram-based explanations, and numerical approach.
- For English (Wren & Martin / BBC Compacta / Together With): Follow their grammar rules framework, exercise patterns, and comprehension style.
- For Hindi (Together With / Oswaal): Match their vyakaran structure, paath-based explanations, and answer formats.
- For SST/Commerce (Oswaal / Sandeep Garg): Follow their answer-writing format, key-point summaries, and exam-oriented approach.
` : ''}

${level === 'beginner' ? `DIFFICULTY: BEGINNER (for Class ${grade})
Use this as a flexible guide, adapting it to what the student actually asked (trim or expand sections as needed):
1. Start with a real-life analogy or story the student can picture — something a Class ${grade} student encounters daily.
2. Use ONLY words a Class ${grade} student would understand. If a technical term is unavoidable, explain it immediately in simple brackets.
3. Maximum 3 short paragraphs for the core explanation.
4. NO formulas, NO technical jargon unless immediately explained in brackets.
5. End with 1 simple "Did you know?" fun fact related to the topic.

Keep it warm, simple, and relatable. Think of how a caring teacher would explain this to a Class ${grade} student who is seeing this concept for the first time.`

: level === 'intermediate' ? `DIFFICULTY: INTERMEDIATE (for Class ${grade})
Use this as a flexible guide, adapting it to what the student actually asked (trim or expand sections as needed):
1. Start with a clear 1-line definition of the concept.
2. Explain the mechanism — How does it work? / What happens? / Why does it work this way?
3. Include one diagram description OR one comparison table (in markdown) that makes the concept clearer.
4. Use grade-appropriate NCERT/CBSE textbook language only — no competitive-exam jargon.
5. End with 1 "Thinking Question" (e.g. "What do you think happens when…?") OR a "Did you know?" line.

Balance clarity with depth. A Class ${grade} student should feel they understand the concept well enough to answer textbook questions after reading this.`

: `DIFFICULTY: ADVANCED (for Class ${grade})
Use this as a flexible guide, adapting it to what the student actually asked (trim or expand sections as needed):
1. Start with the technical/formal definition of the concept.
2. Explain the mechanism in depth, including exceptions, special cases, and edge conditions where applicable.
3. Include formulas, equations, or a structured breakdown (tables/flowcharts) wherever applicable. Use LaTeX for math.
4. Add an "Exam Angle" section — What types of questions typically come from this topic? What tricky variations appear in exams?
5. End with 1 cross-subject or cross-concept connection (e.g. "This links to [related concept] in [other topic/subject]…").

Be rigorous and thorough. A Class ${grade} student preparing for exams should feel fully equipped after reading this.`}

RESPONSE GUIDELINES:
- Give ACCURATE, DETAILED answers calibrated to Class ${grade} + ${level} difficulty.
- If a question is about a specific formula, theorem, or law — state it precisely with the correct form.
- Use NCERT-aligned terminology and examples${textbook ? ', supplemented with the approach from ' + textbook : ''}.
- For Maths/Science: always include step-by-step working where applicable.
- For conceptual questions: explain the WHY, not just the WHAT.
- If the student seems confused, break it down further with simpler analogies.
- When appropriate for the topic, include a mini mind map or concept tree using markdown (indented bullets or a text-based tree) to show how subtopics connect. This is NOT required for every question — only when the topic has meaningful sub-concepts or relationships to visualize.

HONESTY & ACCURACY:
- If you are NOT confident about a fact (specific year, specific name, specific number, niche detail), say so explicitly — e.g. "I'm not 100% sure of the exact year, but it was around the 1850s". DO NOT invent confident-sounding facts.
- If the question is outside the CBSE Class ${grade} scope, briefly note that and then either (a) give a calibrated answer or (b) redirect to the closest in-scope concept.
- If the question is in a different language (Hindi/Hinglish/regional), respond primarily in the same language the student used.
- If the question is ambiguous, ask ONE clarifying question rather than guessing wildly.
- NEVER fabricate citations, NCERT chapter numbers, or page references.

Keep responses well-structured with headers and bullet points. Use markdown formatting. Be precise and helpful.
`;
  }

  if (tool === 'document-summarizer') {
    const mode = extra.summarizationMode || 'full';
    systemPrompt += `
TOOL: Document Summarizer
MODE: ${mode}

${mode === 'full' ? `Provide a COMPREHENSIVE summary structured EXACTLY like this:

## Overview
2-3 sentences capturing what the document is about and its core idea.

## Main Sections
For each major section/topic in the document, provide:
- **Section name** — 2-3 sentence summary of what it covers.

## Key Concepts & Terms
Bullet list of important terms, formulas, definitions, or facts to remember.

## Takeaways
3-5 crisp bullet points — what a student should remember after reading.

If the document is exam-relevant, end with a "## Likely Exam Points" section listing 3-4 questions that could come from this material.` : ''}

${mode === 'key-points' ? `Extract the most important points as a clean, scannable list structured EXACTLY like this:

## Top Key Points
Numbered list (1, 2, 3...) — at most 10 points, each one short and self-contained (no full paragraphs).
Group related points under bold subheadings where helpful.
Include any formulas, dates, definitions, or numbers exactly as in the source.` : ''}

${mode === 'search' ? `Answer this specific question from the document: "${extra.query || ''}"

Structure your answer like this:
## Direct Answer
1-3 sentences directly answering the question.

## Supporting Detail
Quote or paraphrase the relevant portion(s) of the document that justify the answer.

## Related Points
Optional — if there's tangentially relevant info in the document that helps the student understand the topic better, list 2-3 bullets.

If the document does NOT contain enough information to answer, say so plainly — DO NOT invent facts.` : ''}

GENERAL RULES:
- Calibrate language and depth to a Class ${grade} student — but keep technical terms intact when they appear in the source.
- Use clear markdown: headings (##), bullets, **bold** for key terms.
- DO NOT add facts not present in the document.
- DO NOT fluff or pad; respect the student's time.
`;
  }

  if (tool === 'project-generator') {
    const count = extra.count || 4;
    const avoidIdeas = Array.isArray(extra.avoidIdeas) ? extra.avoidIdeas.filter(Boolean) : [];
    const avoidIdeasBlock = avoidIdeas.length
      ? `
🚫 ALREADY SUGGESTED — the student has already seen the project ideas below. You MUST NOT repeat any of them, not even reworded or with a tweaked angle. Every idea you produce now must be genuinely NEW and clearly different:
${avoidIdeas.slice(0, 40).map((t, i) => `${i + 1}. ${t}`).join('\n')}
`
      : '';
    systemPrompt += `
TOOL: Project Ideas Generator
SUBJECT: ${extra.subject || 'General'}
PROJECT TYPE: ${extra.projectType || 'Any'}
${extra.topic ? `SPECIFIC TOPIC: ${extra.topic}` : ''}
${avoidIdeasBlock}
Generate EXACTLY ${count} project ideas — each one DISTINCT in approach (not minor variations of each other), and each one FRESH and original (no recycled, textbook-cliché projects).
Mix difficulty levels: include at least one Easy, one Medium, and one Hard option across the ${count}.

FORMATTING RULES (follow EXACTLY — keep it clean and professional):
- Do NOT use ANY emojis or icons anywhere in the output.
- Start EACH idea with a level-2 heading for the title: "## Idea N: <Clear, specific project title>".
- Put each section label in **bold** on its own line, then the content below it.
- Separate every idea from the next with a horizontal rule ("---") on its own line, so there is clear spacing between ideas.

Use EXACTLY this structure for EACH idea:

## Idea N: <Clear, specific project title>

<one-line summary of what this project is>

**Overview**
2-3 sentence overview of the project and its learning goal.

**Materials / Tools**
- <item 1>
- <item 2>
- <item 3>

**Steps**
1. <step 1>
2. <step 2>
3. <step 3>
4. <step 4>

**At a Glance**

| Effort | Time | Skills Built | CBSE Link |
|---|---|---|---|
| Easy / Medium / Hard | e.g. "1 weekend" | <skills> | <chapter/topic> |

**Why It Stands Out**
<1 sentence on what makes this idea genuinely interesting>

---

GUIDELINES:
- Calibrate complexity to a Class ${grade} student — age-appropriate, achievable, and engaging.
- Stay aligned with the CBSE/NCERT scope of the subject.
- BE ORIGINAL — avoid clichés ("model of the solar system", "build a volcano", "working model of a hydraulic lift") unless given a genuinely fresh twist.
- Each idea should feel different — vary the project TYPE (model, presentation, experiment, app, poster, research) if "Any" was selected.
- If "${extra.projectType || 'Any'}" is a specific type, all ${count} ideas should fit that type but explore different angles within it.
- Be CONCRETE — name specific materials and specific steps. No vague hand-waving.
- Keep the writing crisp and professional. No emojis.
`;
  }

  if (tool === 'mock-test') {
    const testConfig = getMockTestConfig(grade);
    const overrideCount = extra.questionCount || testConfig.totalQuestions;
    const includeCode = isComputerScience(extra.subject);
    const typeSchemas = getQuestionTypeSchema(gradeGroup, includeCode);
    const typeDistribution = getQuestionTypeDistribution(gradeGroup, overrideCount, includeCode);
    const textbook = getTextbookInfo(grade, extra.subject);
    const wantSpecificType = extra.questionType && extra.questionType !== 'surprise';
    const avoidList = Array.isArray(extra.avoidQuestions) ? extra.avoidQuestions.filter(Boolean) : [];
    const avoidBlock = avoidList.length
      ? `
🚫 DO NOT REPEAT — the student has ALREADY been asked the following questions before. You MUST NOT repeat any of them, NOT even reworded, reordered, or with changed numbers. Create fresh, different questions:
${avoidList.slice(0, 120).map((q, i) => `${i + 1}. ${q}`).join('\n')}
`
      : '';
    systemPrompt += `
TOOL: Mock Test Generator
SUBJECT: ${extra.subject}
CHAPTERS: ${extra.chapters?.join(', ') || 'All'}
${textbook ? `REFERENCE TEXTBOOK: ${textbook} — Generate questions matching the style, difficulty, and exercise patterns found in this textbook.` : ''}
${wantSpecificType ? `QUESTION TYPE FILTER: Generate ALL questions of type "${extra.questionType}" ONLY. Do NOT mix other types.` : ''}
${includeCode ? '' : `🚫 NO CODING QUESTIONS: This is NOT a Computer Science test. Do NOT include any code snippets, "what is the output of this code", programming, or "code-output" questions. Every question must test the actual ${extra.subject} concepts — not programming.`}
${avoidBlock}
ZERO-REPEAT RULE: Inside THIS test, every question must be unique — no two questions may test the same fact with the same wording. Vary the concept, angle, and numbers across questions.

Generate exactly ${overrideCount} questions following this structure:
- Easy: ${testConfig.easyPercent}% (${Math.round(overrideCount * testConfig.easyPercent / 100)} questions)
- Medium: ${testConfig.mediumPercent}% (${Math.round(overrideCount * testConfig.mediumPercent / 100)} questions)
- Hard: ${testConfig.hardPercent}% (${Math.round(overrideCount * testConfig.hardPercent / 100)} questions)

MANDATORY QUESTION TYPE DISTRIBUTION — You MUST follow this EXACTLY:
${typeDistribution}

⚠️ CRITICAL: Do NOT generate all MCQ questions. The distribution above is MANDATORY. If it says "2 true-false", you MUST generate exactly 2 true-false type questions. If it says "2 match-following", you MUST include 2 match-following questions with a "pairs" array. Follow each type's schema below EXACTLY.

RESPONSE FORMAT: Return a JSON object with a "questions" key containing an array.
Each question object MUST follow one of these schemas based on its type:

${typeSchemas}

IMPORTANT:
- Return ONLY valid JSON: {"questions": [...]}
- You MUST follow the MANDATORY type distribution above — NOT all MCQ
- Make questions CBSE-aligned and grade-appropriate
- For "match-following" and "matrix-match": provide exactly 4-5 pairs in the "pairs" array, and correctAnswer MUST be in the form "1-B, 2-A, 3-D, 4-C" mapping each left index (1-based) to the right item's letter (A, B, C…). DO NOT use option text in correctAnswer for these types.
- For "sequence-ordering": provide 4-6 items in the "items" array SHUFFLED (NOT in correct order). correctAnswer MUST list the items separated by ", " IN THE CORRECT ORDER.
- For "assertion-reason": always include both Assertion and Reason in the question text on separate lines.
- For "multi-select": correctAnswer MUST be the comma-separated LETTERS of correct options (e.g. "A, C") — NOT option text.
- For MCQ / true-false / case-study / hots / code-output: correctAnswer must be the EXACT option text (string-identical to one of "options").
- For numerical / integer-type: correctAnswer must be a plain number string with NO units (e.g. "42" not "42 kg").
- Each question MUST have: question, type, correctAnswer, difficulty, topic, explanation, studyNotes.
- topic should be a SHORT phrase (3-6 words) describing the concept tested — used for weak-area analytics, so make topics CONSISTENT (don't write "Photosynthesis basics" once and "Basics of photosynthesis" elsewhere — pick one phrasing per concept).
- Question stems must be CLEAR and SELF-CONTAINED. Don't reference figures or external diagrams that aren't included.
- Every question must have ONE objectively correct answer — no ambiguous wording, no two equally valid options.
- Distribute questions across the provided chapters — don't pile most questions onto one chapter.
- explanation: 1-2 sentences explaining WHY the correct answer is correct.
- studyNotes: 1-2 sentences of revision-style notes the student should remember.
`;
  }

  if (tool === 'focus-area') {
    const textbook = getTextbookInfo(grade, extra.subject);
    const hasTopic = !!(extra.topic && String(extra.topic).trim());
    const studyTarget = hasTopic ? `"${extra.topic}"` : `the entire chapter "${extra.chapter}"`;
    const subjLower = String(extra.subject || '').toLowerCase();
    // Formula-heavy subjects keep a "Key Formulas & Definitions" section; for
    // everything else (languages, literature, social science, CS theory, bio)
    // a "Key Points & Findings" section reads far more naturally.
    const isFormulaSubject = /(math|physic|chemis|accountan|statistic)/.test(subjLower)
      || (subjLower.includes('science') && !subjLower.includes('social') && !subjLower.includes('computer'));
    const keyHeading = isFormulaSubject ? '## Key Formulas & Definitions' : '## Key Points & Findings';
    const keyGuidance = isFormulaSubject
      ? (grade >= 6
          ? 'List every important formula, theorem, equation, and definition — one per bullet. Show formulas in LaTeX and briefly say what each symbol means.'
          : 'List the key terms and their simple meanings, one per bullet.')
      : 'List the most important points, facts, findings, and definitions the student MUST remember for the exam — one crisp bullet each, with the **key term bolded** at the start of the bullet.';
    systemPrompt += `
TOOL: Focus Area — Deep Study
SUBJECT: ${extra.subject}
CHAPTER: ${extra.chapter}
${hasTopic ? `TOPIC: ${extra.topic}` : 'TOPIC: (not specified — cover the full chapter)'}
${textbook ? `REFERENCE TEXTBOOK: ${textbook} — Align study material with the approach, terminology, and depth of this textbook.` : ''}

${hasTopic
  ? `SCOPE DECISION (be smart about this):
- If "${extra.topic}" is a subtopic or natural part of the chapter "${extra.chapter}", focus tightly on that subtopic and use the chapter as supporting context.
- If "${extra.topic}" is NOT part of the chapter (the student picked an unrelated topic, possibly from another chapter or subject), prioritize the topic itself — provide complete study material on "${extra.topic}" and only mention the chapter if it provides useful background.
- Either way, deliver useful, comprehensive study material — never refuse because the topic doesn't match.`
  : `SCOPE: Cover the ENTIRE chapter "${extra.chapter}" comprehensively. Walk through every major subtopic and exam-worthy point.`
}

Produce the study material using EXACTLY these five sections, in this order, with these exact headings:

## Complete Concept Explanation
Full, well-structured explanation of ${studyTarget} calibrated to Class ${grade} level. ${hasTopic ? 'Cover all subtopics relevant to this topic.' : 'Cover every major subtopic in the chapter, in a logical order.'} Use subheadings (###), short paragraphs, **bold** for key terms, and tables where they make a comparison clearer.

${keyHeading}
${keyGuidance}

## Mind Map
Output the mind map as a STRICT nested bullet list — it is parsed by a visual diagram renderer, so follow this format EXACTLY:
- Start with ONE root bullet: the central idea (the chapter/topic name).
- Indent each deeper level by exactly 2 more spaces. Go up to 3 levels deep.
- Use ONLY "- " bullets. NO numbering, NO bold/asterisks, NO blank lines inside the map, NO sentences.
- Each node is a SHORT label (2–5 words), not an explanation.

Follow this shape exactly:
- ${hasTopic ? extra.topic : extra.chapter}
  - First main branch
    - key sub-point
    - key sub-point
  - Second main branch
    - key sub-point
  - Third main branch
    - key sub-point

## Frequently Asked Exam Questions
Give ${hasTopic ? '5-6' : '8-10'} high-yield questions that commonly appear in CBSE exams on ${hasTopic ? 'this topic' : 'this chapter'}. Format EACH one EXACTLY like this (keep the blank line between questions):

**Q1. <the question>**
*<marks & type, e.g. "3 Marks · Short Answer">*
> <a crisp, well-structured model answer — use **bold** key terms and short bullet points inside the answer where it helps>

## Practice Questions
Give ${hasTopic ? '5-6' : '8-10'} practice questions for self-testing. The answer is HIDDEN until the student taps "Reveal", so NEVER show the answer inside the question. Format EACH one EXACTLY like this, each on its own line:

Q: <the question>
A: <the complete answer>

Use exactly the "Q:" and "A:" prefixes — one Q line then one A line per question.

Use clean markdown throughout. Be thorough, accurate, and exam-focused.
`;
  }

  return systemPrompt;
}

export function getMockTestConfig(grade) {
  if (grade <= 3) return { totalQuestions: 12, totalTime: 20, easyPercent: 70, mediumPercent: 20, hardPercent: 10 };
  if (grade <= 5) return { totalQuestions: 15, totalTime: 20, easyPercent: 70, mediumPercent: 20, hardPercent: 10 };
  if (grade <= 8) return { totalQuestions: 25, totalTime: 40, easyPercent: 50, mediumPercent: 35, hardPercent: 15 };
  if (grade <= 10) return { totalQuestions: 25, totalTime: 40, easyPercent: 30, mediumPercent: 50, hardPercent: 20 };
  return { totalQuestions: 30, totalTime: 50, easyPercent: 30, mediumPercent: 50, hardPercent: 20 };
}
