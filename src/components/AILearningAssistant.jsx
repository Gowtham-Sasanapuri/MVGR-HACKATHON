import { useState, useCallback } from 'react';
import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  Sparkles, Search, Loader2, AlertCircle, BookOpen,
  ExternalLink, Globe, ChevronDown, ChevronUp, Lightbulb,
  FileText, Star, RefreshCw
} from 'lucide-react';

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const genAI = GEMINI_API_KEY ? new GoogleGenerativeAI(GEMINI_API_KEY) : null;

const CORS_PROXY = 'https://api.allorigins.win/get?url=';

const TYPE_COLORS = {
  article: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  documentation: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  tutorial: 'bg-green-500/20 text-green-400 border-green-500/30',
  course: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  video: 'bg-red-500/20 text-red-400 border-red-500/30',
  reference: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
};

async function scrapeUrl(url) {
  try {
    const proxyUrl = `${CORS_PROXY}${encodeURIComponent(url)}`;
    const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(9000) });
    if (!res.ok) return null;
    const data = await res.json();
    const html = data.contents;
    if (!html) return null;
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    ['script', 'style', 'nav', 'footer', 'header', 'aside', 'iframe', 'noscript', 'form'].forEach(tag => {
      doc.querySelectorAll(tag).forEach(el => el.remove());
    });
    const main =
      doc.querySelector('main') ||
      doc.querySelector('article') ||
      doc.querySelector('[role="main"]') ||
      doc.querySelector('.content') ||
      doc.querySelector('#content') ||
      doc.querySelector('.post-content') ||
      doc.body;
    const text = (main?.textContent || '').replace(/\s+/g, ' ').trim();
    return text.length > 100 ? text.slice(0, 4000) : null;
  } catch {
    return null;
  }
}

function ResourceCard({ resource, index }) {
  const [expanded, setExpanded] = useState(false);
  const typeColor = TYPE_COLORS[resource.type] || TYPE_COLORS.article;
  const hasSummary = resource.summary && resource.summary !== resource.description;

  return (
    <div className="bg-dark-800 rounded-2xl border border-dark-600/50 overflow-hidden shadow-lg shadow-black/20 hover:border-cyan-500/30 transition-colors duration-200">
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 bg-gradient-to-br from-cyan-500/10 to-blue-600/10 rounded-lg border border-cyan-500/20 shrink-0 mt-0.5">
              <Globe className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="min-w-0">
              <span className="text-xs font-medium text-slate-500 mb-1 block">Resource {index + 1}</span>
              <h3 className="text-sm sm:text-base font-semibold text-white leading-snug break-words">{resource.title}</h3>
            </div>
          </div>
          <span className={`text-xs font-medium px-2.5 py-1 rounded-full border shrink-0 ${typeColor}`}>
            {resource.type || 'article'}
          </span>
        </div>

        <p className="text-slate-400 text-sm leading-relaxed mb-4">
          {resource.description}
        </p>

        {hasSummary && (
          <div className="mb-4">
            <button
              onClick={() => setExpanded(v => !v)}
              className="flex items-center gap-1.5 text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors mb-2"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI-extracted insights
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {expanded && (
              <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-xl p-3 sm:p-4">
                <p className="text-slate-300 text-sm leading-relaxed">{resource.summary}</p>
              </div>
            )}
          </div>
        )}

        <a
          href={resource.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-cyan-500/10 to-blue-600/10 hover:from-cyan-500/20 hover:to-blue-600/20 border border-cyan-500/30 text-cyan-400 hover:text-cyan-300 text-sm font-medium rounded-xl transition-all duration-200 group"
        >
          <ExternalLink className="w-3.5 h-3.5 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-200" />
          Visit Resource
        </a>
      </div>
    </div>
  );
}

const STAGE_MESSAGES = {
  thinking: { icon: Sparkles, text: 'Generating explanation and finding resources...' },
  scraping: { icon: Globe, text: 'Fetching content from resources...' },
  refining: { icon: RefreshCw, text: 'Refining insights with AI...' },
};

export default function AILearningAssistant() {
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [showFullExplanation, setShowFullExplanation] = useState(false);

  const handleSearch = useCallback(async () => {
    const trimmed = topic.trim();
    if (!trimmed) return;
    if (!genAI) {
      setError('Gemini API key is not configured. Add VITE_GEMINI_API_KEY to your .env file.');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);
    setStage('thinking');

    try {
      const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

      // Step 1: Get structured explanation + resource list
      const prompt1 = `You are an expert educational AI assistant helping students learn effectively.
The student wants to learn about: "${trimmed}"

Respond ONLY with valid JSON — no markdown fences, no extra text. Use this exact structure:
{
  "explanation": "A clear, comprehensive explanation in 400-600 words. Use simple language.",
  "keyPoints": [
    "Key insight or takeaway 1",
    "Key insight or takeaway 2",
    "Key insight or takeaway 3",
    "Key insight or takeaway 4",
    "Key insight or takeaway 5"
  ],
  "resources": [
    {
      "title": "Full title of the resource",
      "url": "https://real-working-url.com/specific-page",
      "description": "One sentence explaining why this is useful for this topic.",
      "type": "article"
    }
  ]
}

For resources:
- Provide exactly 4 real, publicly accessible URLs.
- Choose from: Wikipedia, MDN Web Docs, GeeksforGeeks, freeCodeCamp, Khan Academy, W3Schools, Investopedia, official documentation, or other reputable educational sites matching the topic.
- The "type" field must be one of: article, documentation, tutorial, course, video, reference.
- Ensure URLs are accurate and real.`;

      const res1 = await model.generateContent(prompt1);
      let raw = res1.response.text().trim();
      raw = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();

      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch {
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) parsed = JSON.parse(match[0]);
      }
      if (!parsed || !parsed.explanation) throw new Error('Could not parse AI response. Please try again.');

      const resources = (parsed.resources || []).slice(0, 4);
      setStage('scraping');

      // Step 2: Scrape each resource in parallel
      const scrapedResults = await Promise.allSettled(
        resources.map(async (r) => ({ ...r, scraped: await scrapeUrl(r.url) }))
      );
      const resourcesWithContent = scrapedResults.map(r =>
        r.status === 'fulfilled' ? r.value : { ...r.reason, scraped: null }
      );

      setStage('refining');

      // Step 3: For scraped content, summarize with Gemini
      const summaryPromises = resourcesWithContent.map(async (r) => {
        if (!r.scraped) return { ...r, summary: null };
        const prompt2 = `A student is learning about "${trimmed}". Below is scraped content from "${r.url}".
Extract and summarize the 3-4 most relevant and useful points about "${trimmed}" from this content. Write clearly in 3-4 sentences. No bullet points — just flowing sentences.

Content:
${r.scraped.slice(0, 3000)}

Respond with only the summary text.`;
        try {
          const res2 = await model.generateContent(prompt2);
          return { ...r, summary: res2.response.text().trim() };
        } catch {
          return { ...r, summary: null };
        }
      });

      const finalResources = await Promise.all(summaryPromises);

      setResult({
        topic: trimmed,
        explanation: parsed.explanation,
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
        resources: finalResources,
      });
    } catch (e) {
      console.error('AI Assistant error:', e);
      if (e.message?.includes('API key')) {
        setError('Invalid Gemini API key. Please check your configuration.');
      } else if (e.message?.includes('quota') || e.message?.includes('429')) {
        setError('API quota exceeded. Please try again in a moment.');
      } else {
        setError(e.message || 'Something went wrong. Please try again.');
      }
    } finally {
      setLoading(false);
      setStage('');
    }
  }, [topic]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !loading) handleSearch();
  };

  const handleReset = () => {
    setTopic('');
    setResult(null);
    setError('');
    setShowFullExplanation(false);
  };

  const StageInfo = stage ? STAGE_MESSAGES[stage] : null;
  const EXPLANATION_LIMIT = 500;
  const explanationTrimmed = result?.explanation?.length > EXPLANATION_LIMIT && !showFullExplanation
    ? result.explanation.slice(0, EXPLANATION_LIMIT) + '...'
    : result?.explanation;

  return (
    <div className="min-h-screen bg-dark-900 p-3 sm:p-4 md:p-8">
      {/* Header */}
      <div className="max-w-4xl mx-auto mb-8">
        <div className="flex items-start sm:items-center gap-3 mb-2">
          <div className="p-2.5 bg-gradient-to-br from-violet-500/20 to-purple-600/20 rounded-xl border border-violet-500/20">
            <Sparkles className="w-7 h-7 text-violet-400" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold bg-gradient-to-r from-violet-400 to-purple-500 bg-clip-text text-transparent">
              AI Learning Assistant
            </h1>
            <p className="text-slate-400 text-xs sm:text-sm">Ask anything — get AI explanations + curated resources with scraped insights</p>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto space-y-6">

        {/* Search Box */}
        <div className="bg-dark-800 rounded-2xl border border-dark-600/50 p-4 sm:p-6 shadow-lg shadow-black/20">
          <label className="block text-sm font-medium text-slate-300 mb-2">
            What do you want to learn?
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
              <input
                type="text"
                value={topic}
                onChange={e => setTopic(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="e.g. Binary Search Trees, Photosynthesis, Recursion, Ohm's Law..."
                disabled={loading}
                className="w-full bg-dark-700 border border-dark-500 text-white placeholder-slate-500 rounded-xl pl-10 pr-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/50 focus:border-violet-500/50 disabled:opacity-60 transition-all"
              />
            </div>
            <div className="flex gap-2 sm:shrink-0">
              {result && (
                <button
                  onClick={handleReset}
                  disabled={loading}
                  className="flex items-center gap-2 px-4 py-3 bg-dark-700 hover:bg-dark-600 border border-dark-500 text-slate-400 hover:text-white rounded-xl text-sm font-medium transition-all duration-200 disabled:opacity-50"
                >
                  <RefreshCw className="w-4 h-4" />
                  Reset
                </button>
              )}
              <button
                onClick={handleSearch}
                disabled={loading || !topic.trim()}
                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white rounded-xl text-sm font-semibold shadow-lg shadow-violet-500/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {loading ? 'Working...' : 'Search'}
              </button>
            </div>
          </div>
          <p className="text-slate-500 text-xs mt-2">Press Enter to search · Results include AI explanation, key points, and scraped resource summaries</p>
        </div>

        {/* Loading State */}
        {loading && StageInfo && (
          <div className="bg-dark-800 rounded-2xl border border-violet-500/20 p-6 shadow-lg shadow-black/20">
            <div className="flex flex-col items-center gap-4 py-4">
              <div className="relative">
                <div className="w-14 h-14 rounded-full bg-gradient-to-br from-violet-500/20 to-purple-600/20 border border-violet-500/30 flex items-center justify-center">
                  <StageInfo.icon className="w-6 h-6 text-violet-400 animate-pulse" />
                </div>
                <div className="absolute inset-0 rounded-full border-2 border-violet-500/30 border-t-violet-400 animate-spin" />
              </div>
              <div className="text-center">
                <p className="text-white font-medium mb-1">{StageInfo.text}</p>
                <div className="flex items-center justify-center gap-2 mt-3">
                  {['thinking', 'scraping', 'refining'].map((s, i) => (
                    <div key={s} className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full transition-colors duration-300 ${
                        stage === s ? 'bg-violet-400' :
                        ['thinking', 'scraping', 'refining'].indexOf(stage) > i ? 'bg-violet-600' : 'bg-dark-600'
                      }`} />
                      {i < 2 && <div className="w-6 h-px bg-dark-600" />}
                    </div>
                  ))}
                </div>
                <div className="flex gap-4 mt-2 text-xs text-slate-500 justify-center">
                  <span className={stage === 'thinking' || ['scraping','refining'].includes(stage) ? 'text-violet-400' : ''}>Think</span>
                  <span className={stage === 'scraping' || stage === 'refining' ? 'text-violet-400' : ''}>Fetch</span>
                  <span className={stage === 'refining' ? 'text-violet-400' : ''}>Refine</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="flex items-start gap-3 bg-red-500/10 border border-red-500/30 rounded-2xl p-4">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <p className="text-red-300 text-sm leading-relaxed">{error}</p>
          </div>
        )}

        {/* Results */}
        {result && !loading && (
          <div className="space-y-5">
            {/* Topic banner */}
            <div className="flex items-center gap-2 px-4 py-2.5 bg-violet-500/10 border border-violet-500/20 rounded-xl w-fit">
              <BookOpen className="w-4 h-4 text-violet-400" />
              <span className="text-violet-300 text-sm font-medium">Results for: <strong className="text-white">{result.topic}</strong></span>
            </div>

            {/* Explanation */}
            <div className="bg-dark-800 rounded-2xl border border-dark-600/50 p-4 sm:p-6 shadow-lg shadow-black/20">
              <div className="flex items-center gap-2 mb-4">
                <div className="p-1.5 bg-violet-500/20 rounded-lg">
                  <Sparkles className="w-4 h-4 text-violet-400" />
                </div>
                <h2 className="text-base sm:text-lg font-semibold text-white">AI Explanation</h2>
              </div>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed whitespace-pre-line">
                {explanationTrimmed}
              </p>
              {result.explanation.length > EXPLANATION_LIMIT && (
                <button
                  onClick={() => setShowFullExplanation(v => !v)}
                  className="mt-3 flex items-center gap-1.5 text-violet-400 hover:text-violet-300 text-sm font-medium transition-colors"
                >
                  {showFullExplanation ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  {showFullExplanation ? 'Show less' : 'Read full explanation'}
                </button>
              )}
            </div>

            {/* Key Points */}
            {result.keyPoints.length > 0 && (
              <div className="bg-dark-800 rounded-2xl border border-dark-600/50 p-4 sm:p-6 shadow-lg shadow-black/20">
                <div className="flex items-center gap-2 mb-4">
                  <div className="p-1.5 bg-yellow-500/20 rounded-lg">
                    <Lightbulb className="w-4 h-4 text-yellow-400" />
                  </div>
                  <h2 className="text-base sm:text-lg font-semibold text-white">Key Points</h2>
                </div>
                <ul className="space-y-2.5">
                  {result.keyPoints.map((point, i) => (
                    <li key={i} className="flex items-start gap-3">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-400 text-xs font-bold flex items-center justify-center mt-0.5">{i + 1}</span>
                      <span className="text-slate-300 text-sm leading-relaxed">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Resources */}
            {result.resources.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <div className="p-1.5 bg-cyan-500/20 rounded-lg">
                    <FileText className="w-4 h-4 text-cyan-400" />
                  </div>
                  <h2 className="text-base sm:text-lg font-semibold text-white">Curated Resources</h2>
                  <span className="text-xs text-slate-500 ml-1">· click AI insights to expand scraped summaries</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {result.resources.map((resource, i) => (
                    <ResourceCard key={i} resource={resource} index={i} />
                  ))}
                </div>
              </div>
            )}

            {/* Footer note */}
            <div className="flex items-center gap-2 text-slate-500 text-xs pb-2">
              <Star className="w-3.5 h-3.5" />
              <span>AI explanations + resource insights powered by Gemini · Always verify critical information</span>
            </div>
          </div>
        )}

        {/* Empty state */}
        {!result && !loading && !error && (
          <div className="bg-dark-800 rounded-2xl border border-dark-600/50 p-8 sm:p-12 shadow-lg shadow-black/20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/20 to-purple-600/20 border border-violet-500/20 flex items-center justify-center mx-auto mb-4">
              <Sparkles className="w-8 h-8 text-violet-400" />
            </div>
            <h3 className="text-white font-semibold text-lg mb-2">Ask Anything</h3>
            <p className="text-slate-400 text-sm max-w-md mx-auto mb-6">
              Type any topic above and get a structured AI explanation, key takeaways, and hand-picked resources with AI-extracted insights from each page.
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {['Binary Search Trees', 'Photosynthesis', 'Newton\'s Laws', 'React Hooks', 'Probability', 'French Revolution'].map(s => (
                <button
                  key={s}
                  onClick={() => setTopic(s)}
                  className="px-3 py-1.5 text-xs bg-dark-700 hover:bg-dark-600 border border-dark-500 text-slate-400 hover:text-white rounded-lg transition-colors duration-150"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
