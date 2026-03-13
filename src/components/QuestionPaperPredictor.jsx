import { useState, useRef, useCallback } from 'react';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { Upload, X, FileText, Sparkles, Loader2, AlertCircle, BookOpen, ChevronDown, ChevronUp } from 'lucide-react';

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const genAI = GEMINI_API_KEY ? new GoogleGenerativeAI(GEMINI_API_KEY) : null;

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const base64 = reader.result.split(',')[1];
            resolve({ inlineData: { data: base64, mimeType: file.type } });
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

export default function QuestionPaperPredictor() {
    const [files, setFiles] = useState([]);
    const [subject, setSubject] = useState('');
    const [result, setResult] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [dragActive, setDragActive] = useState(false);
    const [showTips, setShowTips] = useState(false);
    const fileInputRef = useRef(null);

    const handleFiles = useCallback((newFiles) => {
        const validFiles = Array.from(newFiles).filter(f =>
            ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(f.type)
        );
        if (validFiles.length !== newFiles.length) {
            setError('Some files were skipped — only PDF, PNG, JPG, and WebP are accepted.');
        }
        setFiles(prev => [...prev, ...validFiles]);
    }, []);

    const handleDrag = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
        else if (e.type === 'dragleave') setDragActive(false);
    }, []);

    const handleDrop = useCallback((e) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
    }, [handleFiles]);

    const removeFile = (index) => setFiles(prev => prev.filter((_, i) => i !== index));

    const predict = async () => {
        if (!genAI) {
            setError('Gemini API key is missing. Add VITE_GEMINI_API_KEY to your .env file.');
            return;
        }

        if (!files.length) { setError('Please upload at least one question paper.'); return; }
        if (!subject.trim()) { setError('Please enter a subject or exam name.'); return; }

        setLoading(true);
        setError('');
        setResult('');

        try {
            const model = genAI.getGenerativeModel({ model: 'gemini-3-flash-preview' });

            const fileParts = await Promise.all(files.map(f => fileToBase64(f)));

            const prompt = `You are an expert academic question paper analyst. I'm providing you with ${files.length} previous year question paper(s) for the subject: "${subject.trim()}".

Analyze these question papers thoroughly and predict the most likely questions for the upcoming exam. Consider:

1. **Recurring Topics**: Identify topics that appear frequently across papers.
2. **Question Patterns**: Notice the style of questions (short answer, long answer, MCQ, numerical, etc.).
3. **Weightage Trends**: Which topics carry more marks consistently?
4. **Gaps**: Topics that haven't appeared recently but are important — they may appear next.
5. **Difficulty Progression**: Whether exams are getting harder or following a pattern.

Please provide your prediction in this format:

## 📊 Analysis Summary
A brief overview of the patterns you found.

## 🎯 High-Probability Questions (80%+ chance)
List questions most likely to appear, grouped by topic.

## 🔶 Medium-Probability Questions (50-80% chance)
Questions with a moderate chance of appearing.

## 💡 Wildcard Questions (Below 50%, but worth preparing)
Surprise topics or questions based on gaps in previous papers.

## 📝 Preparation Tips
Key areas to focus on and study strategies specific to this subject.

Be specific with the questions — write them exactly as they might appear on the exam paper. Include mark allocations if patterns are visible.`;

            const response = await model.generateContent([prompt, ...fileParts]);
            const text = response.response.text();
            setResult(text);
        } catch (err) {
            console.error('Gemini API Error:', err);
            if (err.message?.includes('API key')) {
                setError('Invalid API key. Please check your Gemini API key.');
            } else if (err.message?.includes('quota')) {
                setError('API quota exceeded. Please try again later.');
            } else {
                setError(`Failed to generate predictions: ${err.message}`);
            }
        } finally {
            setLoading(false);
        }
    };

    // Simple markdown renderer
    const renderMarkdown = (text) => {
        const lines = text.split('\n');
        return lines.map((line, i) => {
            // Headers
            if (line.startsWith('## ')) return <h2 key={i} className="text-xl font-bold text-white mt-8 mb-3 flex items-center gap-2">{line.replace('## ', '')}</h2>;
            if (line.startsWith('### ')) return <h3 key={i} className="text-lg font-semibold text-cyan-400 mt-5 mb-2">{line.replace('### ', '')}</h3>;
            if (line.startsWith('# ')) return <h1 key={i} className="text-2xl font-bold text-white mt-6 mb-4">{line.replace('# ', '')}</h1>;

            // Bold text
            let content = line;
            const boldParts = content.split(/\*\*(.*?)\*\*/g);
            const rendered = boldParts.map((part, j) =>
                j % 2 === 1 ? <strong key={j} className="text-white font-semibold">{part}</strong> : part
            );

            // List items
            if (line.startsWith('- ') || line.startsWith('* ')) {
                return <li key={i} className="ml-4 text-slate-300 mb-1.5 list-disc list-inside">{rendered.map((r) => typeof r === 'string' ? r.replace(/^[-*] /, '') : r)}</li>;
            }
            if (/^\d+\.\s/.test(line)) {
                return <li key={i} className="ml-4 text-slate-300 mb-1.5 list-decimal list-inside">{rendered.map((r) => typeof r === 'string' ? r.replace(/^\d+\.\s/, '') : r)}</li>;
            }

            // Empty lines
            if (!line.trim()) return <div key={i} className="h-2" />;

            // Normal paragraph
            return <p key={i} className="text-slate-300 mb-2 leading-relaxed">{rendered}</p>;
        });
    };

    const formatFileSize = (bytes) => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    return (
        <div className="min-h-screen bg-dark-900 p-3 sm:p-4 md:p-8">
            {/* Header */}
            <div className="max-w-4xl mx-auto mb-8">
                <div className="flex items-start sm:items-center gap-3 mb-2">
                    <div className="p-2.5 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 rounded-xl border border-cyan-500/20">
                        <BookOpen className="w-7 h-7 text-cyan-400" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-transparent">
                            Question Paper Predictor
                        </h1>
                        <p className="text-slate-400 text-xs sm:text-sm">AI-powered exam question prediction using Gemini</p>
                    </div>
                </div>
            </div>

            <div className="max-w-4xl mx-auto space-y-6">

                {/* Subject Input */}
                <div className="bg-dark-800 rounded-2xl border border-dark-600/50 p-4 sm:p-6 shadow-lg shadow-black/20">
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                        Subject / Exam Name
                    </label>
                    <input
                        type="text"
                        value={subject}
                        onChange={e => setSubject(e.target.value)}
                        placeholder="e.g. Data Structures & Algorithms, Physics II, Organic Chemistry..."
                        className="w-full bg-dark-700 border border-dark-600 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                    />
                </div>

                {/* File Upload Zone */}
                <div className="bg-dark-800 rounded-2xl border border-dark-600/50 p-4 sm:p-6 shadow-lg shadow-black/20">
                    <label className="block text-sm font-medium text-slate-300 mb-3">
                        Upload Previous Year Question Papers
                    </label>

                    <div
                        onDragEnter={handleDrag}
                        onDragLeave={handleDrag}
                        onDragOver={handleDrag}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={`relative border-2 border-dashed rounded-xl p-8 md:p-12 text-center cursor-pointer transition-all duration-300 group
              ${dragActive
                                ? 'border-cyan-400 bg-cyan-500/10 scale-[1.01]'
                                : 'border-dark-600 hover:border-cyan-500/40 hover:bg-dark-700/50'
                            }`}
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            accept=".pdf,.png,.jpg,.jpeg,.webp"
                            onChange={e => { handleFiles(e.target.files); e.target.value = ''; }}
                            className="hidden"
                        />
                        <div className={`inline-flex p-4 rounded-2xl mb-4 transition-all duration-300
              ${dragActive ? 'bg-cyan-500/20' : 'bg-dark-700 group-hover:bg-dark-600'}`}>
                            <Upload className={`w-8 h-8 transition-colors ${dragActive ? 'text-cyan-400' : 'text-slate-400 group-hover:text-cyan-400'}`} />
                        </div>
                        <p className="text-white font-medium mb-1">
                            {dragActive ? 'Drop files here...' : 'Drag & drop question papers here'}
                        </p>
                        <p className="text-slate-500 text-sm">
                            or <span className="text-cyan-400 hover:underline">browse files</span> — PDF, PNG, JPG, WebP
                        </p>
                    </div>

                    {/* File List */}
                    {files.length > 0 && (
                        <div className="mt-4 space-y-2">
                            <p className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">
                                {files.length} file{files.length > 1 ? 's' : ''} uploaded
                            </p>
                            {files.map((file, index) => (
                                <div
                                    key={index}
                                    className="flex items-center justify-between bg-dark-700/70 border border-dark-600/50 rounded-xl px-4 py-3 group/file hover:border-cyan-500/20 transition-all"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="p-1.5 bg-cyan-500/10 rounded-lg flex-shrink-0">
                                            <FileText className="w-4 h-4 text-cyan-400" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="text-sm text-white truncate">{file.name}</p>
                                            <p className="text-xs text-slate-500">{formatFileSize(file.size)}</p>
                                        </div>
                                    </div>
                                    <button
                                        onClick={(e) => { e.stopPropagation(); removeFile(index); }}
                                        className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all flex-shrink-0"
                                        title="Remove file"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Tips Accordion */}
                <button
                    onClick={() => setShowTips(!showTips)}
                    className="w-full bg-dark-800 rounded-2xl border border-dark-600/50 p-4 shadow-lg shadow-black/20 flex items-center justify-between hover:border-cyan-500/20 transition-all"
                >
                    <span className="text-sm text-slate-400 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-yellow-400" />
                        Tips for better predictions
                    </span>
                    {showTips ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                </button>
                {showTips && (
                    <div className="bg-dark-800 rounded-2xl border border-dark-600/50 p-4 sm:p-6 -mt-4 shadow-lg shadow-black/20">
                        <ul className="space-y-2 text-sm text-slate-400">
                            <li className="flex items-start gap-2">
                                <span className="text-cyan-400 mt-1">•</span>
                                Upload <strong className="text-white">3–5 years</strong> of papers for best results
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-cyan-400 mt-1">•</span>
                                Ensure papers are <strong className="text-white">clear and readable</strong> (high-resolution scans)
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-cyan-400 mt-1">•</span>
                                Include papers from the <strong className="text-white">same professor or university</strong> for pattern consistency
                            </li>
                            <li className="flex items-start gap-2">
                                <span className="text-cyan-400 mt-1">•</span>
                                Add the <strong className="text-white">exact subject name</strong> for more context-aware predictions
                            </li>
                        </ul>
                    </div>
                )}

                {/* Error Message */}
                {error && (
                    <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 flex items-start gap-3">
                        <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                        <p className="text-red-300 text-sm">{error}</p>
                        <button onClick={() => setError('')} className="ml-auto text-red-400 hover:text-red-300">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                )}

                {/* Predict Button */}
                <button
                    onClick={predict}
                    disabled={loading}
                    className={`w-full py-4 rounded-xl font-semibold text-lg transition-all duration-300 flex items-center justify-center gap-3
            ${loading
                            ? 'bg-dark-600 text-slate-400 cursor-not-allowed'
                            : 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white hover:shadow-lg hover:shadow-cyan-500/25 hover:scale-[1.01] active:scale-[0.99]'
                        }`}
                >
                    {loading ? (
                        <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            Analyzing papers & predicting questions...
                        </>
                    ) : (
                        <>
                            <Sparkles className="w-5 h-5" />
                            Predict Questions
                        </>
                    )}
                </button>

                {/* Results */}
                {result && (
                    <div className="bg-dark-800 rounded-2xl border border-dark-600/50 p-4 sm:p-6 md:p-8 shadow-lg shadow-black/20">
                        <div className="flex items-center gap-2 mb-6 pb-4 border-b border-dark-600/50">
                            <Sparkles className="w-5 h-5 text-yellow-400" />
                            <h2 className="text-lg font-bold text-white">Predicted Questions</h2>
                        </div>
                        <div className="prose-dark">
                            {renderMarkdown(result)}
                        </div>
                    </div>
                )}

                {/* Footer */}
                <p className="text-center text-xs text-slate-600 pb-8">
                    Powered by Google Gemini AI • Predictions are AI-generated and for study reference only
                </p>
            </div>
        </div>
    );
}
