import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiDownload, FiEye, FiEyeOff, FiBookOpen, FiMap, FiHelpCircle, FiEdit3, FiTarget, FiImage } from 'react-icons/fi';
import AppLayout from '../components/AppLayout';
import PageHeader from '../components/PageHeader';
import ChatMarkdown from '../components/ChatMarkdown';
import MindMap from '../components/MindMap';
import { useAuth } from '../contexts/AuthContext';
import { aiAPI, curriculumAPI } from '../utils/api';
import toast from 'react-hot-toast';

const tabs = [
  { id: 'concepts', label: 'Concepts', icon: FiBookOpen },
  { id: 'mindmap', label: 'Mind Map', icon: FiMap },
  { id: 'infographics', label: 'Infographics', icon: FiImage },
  { id: 'exam-questions', label: 'Exam Questions', icon: FiHelpCircle },
  { id: 'practice', label: 'Practice', icon: FiEdit3 },
];

// Lightweight Markdown → HTML for the printable PDF. The on-screen view uses
// react-markdown, but the print window is a bare document, so we convert the
// common constructs (headings, bold/italic, lists, inline code) ourselves —
// otherwise the PDF shows raw "##" / "**" syntax.
function mdToHtml(md) {
  if (!md) return '';
  const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const inline = (t) => escape(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*(?!\*)(.+?)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/`(.+?)`/g, '<code>$1</code>');

  const lines = md.split('\n');
  let html = '';
  let list = null; // 'ul' | 'ol'
  const closeList = () => { if (list) { html += `</${list}>`; list = null; } };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) { closeList(); continue; }
    // Skip markdown table separator rows like |---|---|
    if (/^\s*\|?[\s:|-]+\|?\s*$/.test(line) && line.includes('-')) continue;
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)/))) {
      closeList();
      const lvl = m[1].length;
      html += `<h${lvl}>${inline(m[2])}</h${lvl}>`;
    } else if ((m = line.match(/^\s*[-*]\s+(.*)/))) {
      if (list !== 'ul') { closeList(); html += '<ul>'; list = 'ul'; }
      html += `<li>${inline(m[1])}</li>`;
    } else if ((m = line.match(/^\s*\d+[.)]\s+(.*)/))) {
      if (list !== 'ol') { closeList(); html += '<ol>'; list = 'ol'; }
      html += `<li>${inline(m[1])}</li>`;
    } else if (line.includes('|') && line.replace(/[^|]/g, '').length >= 2) {
      // Render a markdown table row as a simple pipe-free line
      closeList();
      const cells = line.split('|').map(c => c.trim()).filter(Boolean);
      html += `<p>${cells.map(inline).join(' &nbsp;·&nbsp; ')}</p>`;
    } else {
      closeList();
      html += `<p>${inline(line)}</p>`;
    }
  }
  closeList();
  return html;
}

function parseSections(markdown) {
  const sections = { concepts: '', mindmap: '', 'exam-questions': '', practice: '' };
  if (!markdown) return sections;

  const lines = markdown.split('\n');
  let currentSection = 'concepts';

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (lower.includes('mind map') || lower.includes('concept tree') || lower.includes('concept map')) {
      currentSection = 'mindmap';
    } else if (lower.includes('frequently asked') || lower.includes('exam question')) {
      currentSection = 'exam-questions';
    } else if (lower.includes('practice question')) {
      currentSection = 'practice';
    }
    sections[currentSection] += line + '\n';
  }

  return sections;
}

function parsePracticeQA(markdown) {
  if (!markdown.trim()) return [];
  const blocks = markdown.split(/(?=(?:^|\n)(?:#{1,3}\s*)?(?:\d+[\.\)]\s*|Q\d*[\.:]\s*|[-*]\s*\*\*Q))/i);
  const cards = [];

  for (const block of blocks) {
    // Drop the "## ✍️ Practice Questions" heading and any stray heading lines
    // so they never get rendered as a fake question card.
    const trimmed = block
      .split('\n')
      .filter(l => !/^\s*#{1,6}\s/.test(l))
      .join('\n')
      .trim();
    if (!trimmed || trimmed.length < 10) continue;

    const cleanQ = (q) => q.replace(/^\s*(?:\*\*)?(?:Q\d*[\.:]\s*|Question\s*\d*[\.:]\s*|\d+[\.\)]\s*)(?:\*\*)?/i, '').trim();
    const answerMatch = trimmed.match(/\n\s*(?:A[\.:]\s*|(?:\*\*)?Answer[\.:]\s*(?:\*\*)?)([\s\S]*)/i);
    if (answerMatch) {
      const question = cleanQ(trimmed.substring(0, answerMatch.index).trim());
      const answer = answerMatch[1].trim();
      if (question && answer) cards.push({ question, answer });
    } else if (/\?\s*$/.test(trimmed) || /^\s*(?:Q\d*[\.:]|\d+[\.\)])/i.test(trimmed)) {
      // A genuine question with no parsed answer — keep it (still no answer shown).
      cards.push({ question: cleanQ(trimmed), answer: '' });
    }
  }

  return cards;
}

function PracticeCard({ card, index }) {
  const [revealed, setRevealed] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="bg-white border border-gray-100 rounded-xl overflow-hidden"
    >
      <div className="p-4">
        <ChatMarkdown content={card.question} />
      </div>
      {card.answer && (
        <>
          <button
            onClick={() => setRevealed(!revealed)}
            className="w-full flex items-center justify-center gap-2 py-2.5 border-t border-gray-100 text-sm font-medium text-primary-500 hover:bg-primary-50 transition-colors"
          >
            {revealed ? <><FiEyeOff size={14} /> Hide Answer</> : <><FiEye size={14} /> Reveal Answer</>}
          </button>
          {revealed && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="px-4 pb-4 bg-green-50 border-t border-green-100"
            >
              <div className="pt-3">
                <ChatMarkdown content={card.answer} />
              </div>
            </motion.div>
          )}
        </>
      )}
    </motion.div>
  );
}

export default function FocusArea() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { subject, chapter } = location.state || {};

  const [chapters, setChapters] = useState([]);
  const [selectedChapter, setSelectedChapter] = useState(chapter || '');
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState('');
  const [activeTab, setActiveTab] = useState('concepts');
  const [infographics, setInfographics] = useState([]);
  const [infoLoading, setInfoLoading] = useState(false);
  const [lightbox, setLightbox] = useState(null);

  // Close the infographic lightbox on Escape.
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e) => { if (e.key === 'Escape') setLightbox(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  useEffect(() => {
    if (!subject) { navigate('/exam-prep'); return; }
    if (user?.grade) {
      curriculumAPI.getChapters(user.grade, subject).then(res => setChapters(res.data.chapters)).catch(() => {});
    }
  }, [subject, user?.grade]);

  const handleGenerate = async () => {
    if (!selectedChapter) return toast.error('Select a chapter');
    setLoading(true);
    setResult('');
    setActiveTab('concepts');
    setInfographics([]);
    try {
      const res = await aiAPI.focusArea({ subject, chapter: selectedChapter, topic: topic.trim() });
      setResult(res.data.response);

      // Fetch infographics for this topic/chapter in the background (non-blocking).
      setInfoLoading(true);
      aiAPI.smartImages(topic.trim() || selectedChapter, user?.grade, subject, 'infographic')
        .then(r => setInfographics(r.data?.images || []))
        .catch(() => {})
        .finally(() => setInfoLoading(false));
    } catch {
      toast.error('Failed to generate study material');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPDF = () => {
    if (!result) return;
    const win = window.open('', '_blank');
    if (!win) { toast.error('Allow pop-ups to download the report'); return; }
    const heading = topic.trim() ? topic.trim() : 'Full Chapter';
    win.document.write(`
      <html><head><title>Focus Area — ${heading}</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 20px; color: #333; line-height: 1.6; }
        h1 { color: #4ea3ff; font-size: 20px; }
        h2 { font-size: 16px; margin-top: 20px; border-bottom: 1px solid #eee; padding-bottom: 5px; }
        h3 { font-size: 14px; margin-top: 15px; }
        pre { background: #f5f5f5; padding: 10px; border-radius: 5px; font-size: 12px; overflow-x: auto; }
        code { background: #f5f5f5; padding: 2px 4px; border-radius: 3px; font-size: 12px; }
        ul, ol { padding-left: 20px; }
        table { width: 100%; border-collapse: collapse; margin: 10px 0; }
        td, th { padding: 6px 10px; border: 1px solid #ddd; font-size: 12px; }
      </style></head><body>
      <h1>${subject} — ${selectedChapter}</h1>
      <h2>${heading}</h2>
      <div>${mdToHtml(result)}</div>
      </body></html>
    `);
    win.document.close();
    win.print();
  };

  const sections = parseSections(result);
  const practiceCards = parsePracticeQA(sections.practice);

  return (
    <AppLayout activeTool="exam-prep">
      <div className="p-6 md:p-8 max-w-4xl mx-auto">
        <PageHeader
          icon={FiTarget}
          eyebrow="Focus Area"
          title={subject ? `Deep-study: ${subject}` : 'Deep-study any topic.'}
          subtitle="Pick a chapter, optionally narrow to a specific topic — get concepts, mind maps, exam questions, and click-to-reveal practice cards."
        />

        <div className="mt-7 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[12.5px] font-semibold text-gray-700 mb-1.5">Chapter <span className="text-rose-500">*</span></label>
            <select
              value={selectedChapter} onChange={e => setSelectedChapter(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 outline-none text-sm bg-white"
            >
              <option value="">Select chapter</option>
              {chapters.map((ch, i) => <option key={i} value={ch}>{ch}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold text-gray-700 mb-1.5">
              Specific Topic <span className="text-gray-400 font-normal">(optional)</span>
            </label>
            <input
              type="text" value={topic} onChange={e => setTopic(e.target.value)}
              placeholder="Leave blank to cover the whole chapter"
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100 outline-none text-sm"
            />
            <p className="text-[11px] text-gray-400 mt-1.5">
              Tip: any topic works — even one outside this chapter.
            </p>
          </div>
        </div>

        <button
          onClick={handleGenerate} disabled={loading}
          className="w-full mt-5 py-3 bg-gradient-to-r from-primary-500 to-primary-600 text-white rounded-xl font-semibold hover:opacity-95 transition-opacity disabled:opacity-50 shadow-[0_10px_28px_-12px_rgba(46,134,193,0.5)]"
        >
          {loading ? 'Generating study material…' : 'Generate Focus Area'}
        </button>

        {loading && (
          <div className="mt-6 surface p-6 space-y-3">
            <div className="skeleton h-4 w-1/2" />
            <div className="skeleton h-3 w-full" />
            <div className="skeleton h-3 w-5/6" />
            <div className="skeleton h-3 w-3/4" />
            <div className="skeleton h-3 w-2/3" />
          </div>
        )}

        {result && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
            {/* Tab Navigation */}
            <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
              <div className="segmented">
                {tabs.map(tab => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      data-active={activeTab === tab.id}
                      className="flex items-center gap-1.5"
                    >
                      <Icon size={13} /> {tab.label}
                    </button>
                  );
                })}
              </div>
              <button
                onClick={handleDownloadPDF}
                className="flex items-center gap-1.5 px-3 py-2 text-[12.5px] font-semibold text-primary-600 border border-primary-200 rounded-xl hover:bg-primary-50 transition-colors"
              >
                <FiDownload size={13} /> PDF
              </button>
            </div>

            <div className="surface p-6">
              {activeTab === 'practice' ? (
                practiceCards.length > 0 ? (
                  <div className="space-y-3">
                    <p className="text-[11.5px] text-gray-400 mb-2">Tap each card to reveal the answer</p>
                    {practiceCards.map((card, i) => (
                      <PracticeCard key={i} card={card} index={i} />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">No practice questions available.</p>
                )
              ) : activeTab === 'mindmap' ? (
                <MindMap
                  markdown={sections.mindmap}
                  fallback={<ChatMarkdown content={sections.mindmap || 'Mind map not available for this section.'} />}
                />
              ) : activeTab === 'infographics' ? (
                infoLoading ? (
                  <div>
                    <p className="text-[11.5px] text-gray-400 mb-2">Finding infographics…</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {Array.from({ length: 3 }).map((_, k) => (
                        <div key={k} className="relative overflow-hidden h-40 rounded-xl border border-gray-200 bg-gray-100">
                          <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
                        </div>
                      ))}
                    </div>
                  </div>
                ) : infographics.length > 0 ? (
                  <div>
                    <p className="text-[11.5px] text-gray-400 mb-2">Tap an infographic to view it full-size</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {infographics.map((img, k) => (
                        <img
                          key={k}
                          src={img.thumb || img.url}
                          alt={img.query || 'infographic'}
                          title={img.query || ''}
                          loading="lazy"
                          onClick={() => setLightbox(img)}
                          className="w-full h-40 object-cover rounded-xl border border-gray-200 hover:opacity-90 transition cursor-zoom-in"
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        />
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-gray-400">No infographics found for this topic.</p>
                )
              ) : (
                <ChatMarkdown content={sections[activeTab] || 'Content not available for this section.'} />
              )}
            </div>
          </motion.div>
        )}
      </div>

      {/* Full-image lightbox for infographics — centered, no redirect. */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            onClick={() => setLightbox(null)}
            aria-label="Close"
            className="absolute top-3 right-5 text-white/80 hover:text-white text-4xl leading-none"
          >&times;</button>
          <img
            src={lightbox.url || lightbox.thumb}
            alt={lightbox.query || 'infographic'}
            onClick={(e) => e.stopPropagation()}
            onError={(e) => { if (lightbox.thumb && e.currentTarget.src !== lightbox.thumb) e.currentTarget.src = lightbox.thumb; }}
            className="max-w-[92vw] max-h-[86vh] object-contain rounded-lg shadow-2xl"
          />
          {lightbox.query && (
            <div className="absolute bottom-4 left-0 right-0 text-center text-white/70 text-xs px-4">{lightbox.query}</div>
          )}
        </div>
      )}
    </AppLayout>
  );
}
