import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Toaster, toast } from 'react-hot-toast';
import confetti from 'canvas-confetti';
import {
    Search, Bell, Menu, X, ChevronDown, ChevronRight,
    Users, BookOpen, Calendar, Eye, Check, XCircle,
    Plus, Trash2, GripVertical, Save, Loader2,
    FileText, Clock, Filter, ExternalLink, Download,
    ChevronLeft, Settings, LogOut, Home,
    Hash, CreditCard, AlignLeft, Sparkles, BarChart3,
    User, Mail, GraduationCap, Star,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { db, storage } from '../firebase';
import { collection, doc, getDoc, getDocs, addDoc, updateDoc, deleteDoc, query, where, serverTimestamp, writeBatch, arrayUnion } from 'firebase/firestore';
import { ref, getDownloadURL } from 'firebase/storage';
import supabase from '../supabase';

/* ═══════════════════════════════════════════════════════════
   STATUS BADGE component
   ═══════════════════════════════════════════════════════════ */
function StatusBadge({ status }) {
    const styles = {
        pending: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
        approved: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
        rejected: 'bg-red-500/15 text-red-400 border-red-500/30',
    };
    return (
        <span className={`px-3 py-1 rounded-full text-xs font-semibold border capitalize ${styles[status] || styles.pending}`}>
            {status}
        </span>
    );
}

/* ═══════════════════════════════════════════════════════════
   MODAL component — reusable overlay
   ═══════════════════════════════════════════════════════════ */
function Modal({ open, onClose, title, children, wide }) {
    if (!open) return null;
    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-fade-in" />
            {/* Panel */}
            <div
                className={`relative z-10 bg-[#0f172a] border border-cyan-500/20 rounded-2xl shadow-2xl shadow-cyan-500/5 w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[85vh] flex flex-col animate-scale-in`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-white/5">
                    <h2 className="text-lg font-bold text-white">{title}</h2>
                    <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition">
                        <X size={18} />
                    </button>
                </div>
                {/* Body */}
                <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
                    {children}
                </div>
            </div>
            <style>{`
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes scale-in { from { opacity: 0; transform: scale(0.92); } to { opacity: 1; transform: scale(1); } }
        .animate-fade-in { animation: fade-in 0.2s ease; }
        .animate-scale-in { animation: scale-in 0.25s cubic-bezier(0.22, 1, 0.36, 1); }
      `}</style>
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════
   SLIDE PANEL — right-side drawer (for subject editing)
   ═══════════════════════════════════════════════════════════ */
function SlidePanel({ open, onClose, title, children }) {
    return (
        <>
            {/* Backdrop */}
            {open && <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:bg-transparent lg:backdrop-blur-none" onClick={onClose} />}
            {/* Panel */}
            <div className={`fixed top-0 right-0 z-50 h-full w-full max-w-xl bg-[#0b1120] border-l border-cyan-500/10 shadow-2xl shadow-cyan-500/5 transform transition-transform duration-300 ease-out ${open ? 'translate-x-0' : 'translate-x-full'} flex flex-col`}>
                <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-white/5 shrink-0">
                    <h2 className="text-lg font-bold text-white truncate">{title}</h2>
                    <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition">
                        <X size={18} />
                    </button>
                </div>
                <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
                    {children}
                </div>
            </div>
        </>
    );
}


/* ═══════════════════════════════════════════════════════════
   FEATURE 1: AUTHOR REQUESTS TAB
   ═══════════════════════════════════════════════════════════ */
function AuthorRequestsTab() {
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [page, setPage] = useState(1);
    const perPage = 5;

    // Modals
    const [viewReq, setViewReq] = useState(null);
    const [rejectReq, setRejectReq] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    const mapAuthorDoc = useCallback((id, data) => {
        const createdDate = data.createdAt?.toDate ? data.createdAt.toDate() : null;
        const active = !!data.active;
        const rejected = !!data.rejected;
        const status = rejected ? 'rejected' : active ? 'approved' : 'pending';

        return {
            id,
            name: data.fullName || data.name || 'Unknown',
            roll: data.rollNumber || data.roll || 'N/A',
            email: data.email || 'N/A',
            date: createdDate ? createdDate.toLocaleDateString('en-IN') : 'N/A',
            dept: data.department || data.dept || 'N/A',
            year: data.year || 'N/A',
            cgpa: data.cgpa || 'N/A',
            motivation: data.reason || data.motivation || 'No reason provided',
            skills: Array.isArray(data.skills) ? data.skills : [],
            status,
            active,
            rejected,
            rejectReason: data.rejectReason || '',
            resume: data.resumeName || data.resume || 'Not uploaded',
            resumePath: data.resumePath || '',
            resumeUrl: data.resumeUrl || '',
        };
    }, []);

    const fetchRequests = useCallback(async () => {
        setLoading(true);
        try {
            const snap = await getDocs(collection(db, 'authors'));
            const mapped = snap.docs.map((docSnap) => mapAuthorDoc(docSnap.id, docSnap.data()));
            setRequests(mapped);
        } catch (error) {
            console.error('Error fetching author requests:', error);
            toast.error('Failed to load author requests');
        } finally {
            setLoading(false);
        }
    }, [mapAuthorDoc]);

    useEffect(() => {
        fetchRequests();
    }, [fetchRequests]);

    // Filtered + paginated
    const filtered = useMemo(() => {
        return requests.filter((r) => {
            const queryText = search.toLowerCase();
            const matchSearch =
                (r.name || '').toLowerCase().includes(queryText) ||
                (r.roll || '').toLowerCase().includes(queryText) ||
                (r.email || '').toLowerCase().includes(queryText);
            const matchStatus = statusFilter === 'all' || r.status === statusFilter;
            return matchSearch && matchStatus;
        });
    }, [requests, search, statusFilter]);

    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    const paginated = filtered.slice((page - 1) * perPage, page * perPage);

    // Actions
    const handleApprove = async (id) => {
        try {
            await updateDoc(doc(db, 'authors', id), {
                active: true,
                rejected: false,
                rejectReason: '',
                updatedAt: serverTimestamp(),
            });

            setRequests((prev) => prev.map((r) => r.id === id
                ? { ...r, active: true, rejected: false, rejectReason: '', status: 'approved' }
                : r));

            if (viewReq?.id === id) {
                setViewReq((prev) => prev
                    ? { ...prev, active: true, rejected: false, rejectReason: '', status: 'approved' }
                    : prev);
            }

            confetti({ particleCount: 120, spread: 70, origin: { y: 0.6 }, colors: ['#00d4ff', '#3b82f6', '#22c55e', '#fff'] });
            toast.success('Author activated successfully!', { style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(0,212,255,0.2)' } });
        } catch (error) {
            console.error('Error approving author:', error);
            toast.error('Failed to activate author');
        }
    };

    const handleReject = async () => {
        if (!rejectReason.trim()) { toast.error('Please provide a reason'); return; }

        try {
            await updateDoc(doc(db, 'authors', rejectReq.id), {
                active: false,
                rejected: true,
                rejectReason: rejectReason.trim(),
                updatedAt: serverTimestamp(),
            });

            setRequests((prev) => prev.map((r) => r.id === rejectReq.id
                ? { ...r, active: false, rejected: true, status: 'rejected', rejectReason: rejectReason.trim() }
                : r));

            if (viewReq?.id === rejectReq.id) {
                setViewReq((prev) => prev
                    ? { ...prev, active: false, rejected: true, status: 'rejected', rejectReason: rejectReason.trim() }
                    : prev);
            }

            toast('Request rejected', { icon: '🚫', style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(239,68,68,0.2)' } });
            setRejectReq(null);
            setRejectReason('');
        } catch (error) {
            console.error('Error rejecting request:', error);
            toast.error('Failed to reject request');
        }
    };

    // View resume handler
    const handleViewResume = async (request) => {
        try {
            if (request.resumeUrl) {
                window.open(request.resumeUrl, '_blank');
                return;
            }

            if (request.resumePath) {
                const resumeRef = ref(storage, request.resumePath);
                const url = await getDownloadURL(resumeRef);
                window.open(url, '_blank');
                return;
            }

            // Try to get from Firebase Storage first
            const resumeRef = ref(storage, `resumes/${request.resume}`);
            const url = await getDownloadURL(resumeRef);
            window.open(url, '_blank');
        } catch (error) {
            // Fallback: open as local file or show toast
            toast.error('Resume not found in storage. Please upload the resume first.', {
                style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(239,68,68,0.2)' }
            });
            console.log('Resume fetch error:', error);
        }
    };

    return (
        <div>
            {loading && (
                <div className="mb-6 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-300">
                    <Loader2 size={16} className="animate-spin text-cyan-400" />
                    Loading author requests from Firebase...
                </div>
            )}

            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-white">Author Requests</h1>
                    <p className="text-slate-400 text-sm mt-1">{filtered.length} request{filtered.length !== 1 ? 's' : ''} found</p>
                </div>
                <div className="flex gap-3 flex-wrap">
                    {/* Search */}
                    <div className="relative">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                        <input
                            type="text"
                            placeholder="Search name, roll, email…"
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                            className="pl-9 pr-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/20 w-full sm:w-56 transition"
                        />
                    </div>
                    {/* Status filter */}
                    <StyledSelect
                        value={statusFilter}
                        onChange={(v) => { setStatusFilter(v); setPage(1); }}
                        options={[
                            { value: 'all', label: 'All Status' },
                            { value: 'pending', label: 'Pending' },
                            { value: 'approved', label: 'Approved' },
                            { value: 'rejected', label: 'Rejected' },
                        ]}
                        icon={Filter}
                    />
                </div>
            </div>

            {/* Table */}
            <div className="bg-white/[0.02] border border-white/5 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead>
                            <tr className="border-b border-white/5">
                                <th className="px-5 py-3.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">Name</th>
                                <th className="px-5 py-3.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">Roll No</th>
                                <th className="px-5 py-3.5 text-xs font-semibold text-slate-400 uppercase tracking-wider hidden md:table-cell">Email</th>
                                <th className="px-5 py-3.5 text-xs font-semibold text-slate-400 uppercase tracking-wider hidden lg:table-cell">Date</th>
                                <th className="px-5 py-3.5 text-xs font-semibold text-slate-400 uppercase tracking-wider hidden xl:table-cell">Motivation</th>
                                <th className="px-5 py-3.5 text-xs font-semibold text-slate-400 uppercase tracking-wider">Status</th>
                                <th className="px-5 py-3.5 text-xs font-semibold text-slate-400 uppercase tracking-wider text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {paginated.map((req) => (
                                <tr key={req.id} className="border-b border-white/[0.03] hover:bg-white/[0.02] transition">
                                    <td className="px-5 py-3.5 font-medium text-white whitespace-nowrap">{req.name}</td>
                                    <td className="px-5 py-3.5 text-slate-300 font-mono text-xs">{req.roll}</td>
                                    <td className="px-5 py-3.5 text-slate-400 hidden md:table-cell">{req.email}</td>
                                    <td className="px-5 py-3.5 text-slate-400 hidden lg:table-cell">{req.date}</td>
                                    <td className="px-5 py-3.5 text-slate-400 hidden xl:table-cell max-w-[200px] truncate">{req.motivation}</td>
                                    <td className="px-5 py-3.5"><StatusBadge status={req.status} /></td>
                                    <td className="px-5 py-3.5">
                                        <div className="flex items-center justify-end gap-2">
                                            <button onClick={() => setViewReq(req)} className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10 transition" title="View">
                                                <Eye size={16} />
                                            </button>
                                            {req.status === 'pending' && (
                                                <>
                                                    <button onClick={() => handleApprove(req.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition" title="Approve">
                                                        <Check size={16} />
                                                    </button>
                                                    <button onClick={() => { setRejectReq(req); setRejectReason(''); }} className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition" title="Reject">
                                                        <XCircle size={16} />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {paginated.length === 0 && (
                                <tr><td colSpan={7} className="px-5 py-12 text-center text-slate-500">No requests found</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
                {/* Pagination */}
                {totalPages > 1 && (
                    <div className="flex items-center justify-between px-5 py-3 border-t border-white/5">
                        <span className="text-xs text-slate-500">Page {page} of {totalPages}</span>
                        <div className="flex gap-1.5">
                            <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition">
                                <ChevronLeft size={14} />
                            </button>
                            {Array.from({ length: totalPages }, (_, i) => (
                                <button key={i} onClick={() => setPage(i + 1)} className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${page === i + 1 ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30' : 'bg-white/5 text-slate-400 hover:bg-white/10'}`}>
                                    {i + 1}
                                </button>
                            ))}
                            <button disabled={page >= totalPages} onClick={() => setPage(page + 1)} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-slate-300 hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition">
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* View Detail Modal */}
            <Modal open={!!viewReq} onClose={() => setViewReq(null)} title="Request Details" wide>
                {viewReq && (
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <InfoBlock icon={<User size={15} />} label="Full Name" value={viewReq.name} />
                            <InfoBlock icon={<Hash size={15} />} label="Roll Number" value={viewReq.roll} />
                            <InfoBlock icon={<Mail size={15} />} label="Email" value={viewReq.email} />
                            <InfoBlock icon={<GraduationCap size={15} />} label="Department" value={viewReq.dept} />
                            <InfoBlock icon={<Calendar size={15} />} label="Year" value={viewReq.year} />
                            <InfoBlock icon={<Star size={15} />} label="CGPA" value={viewReq.cgpa} />
                            <InfoBlock icon={<Clock size={15} />} label="Applied On" value={viewReq.date} />
                            <div className="bg-white/[0.03] rounded-xl p-3 border border-white/5">
                                <div className="flex items-center gap-1.5 mb-1">
                                    <span className="text-cyan-500"><FileText size={15} /></span>
                                    <span className="text-[10px] text-slate-500 uppercase font-semibold tracking-wider">Resume</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <p className="text-sm text-white font-medium flex-1 truncate">{viewReq.resume}</p>
                                    <button
                                        onClick={() => handleViewResume(viewReq)}
                                        className="p-1.5 rounded-lg bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 transition"
                                        title="View Resume"
                                    >
                                        <ExternalLink size={14} />
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500 uppercase font-semibold tracking-wider mb-1.5">Skills</p>
                            <div className="flex flex-wrap gap-2">
                                {viewReq.skills.map((s) => <span key={s} className="px-3 py-1 bg-cyan-500/10 border border-cyan-500/20 rounded-full text-xs font-medium text-cyan-400">{s}</span>)}
                            </div>
                        </div>
                        <div>
                            <p className="text-xs text-slate-500 uppercase font-semibold tracking-wider mb-1.5">Motivation</p>
                            <p className="text-slate-300 text-sm leading-relaxed bg-white/[0.03] rounded-xl p-4 border border-white/5">{viewReq.motivation}</p>
                        </div>
                        {viewReq.rejectReason && (
                            <div>
                                <p className="text-xs text-red-400 uppercase font-semibold tracking-wider mb-1.5">Rejection Reason</p>
                                <p className="text-red-300 text-sm bg-red-500/5 rounded-xl p-4 border border-red-500/10">{viewReq.rejectReason}</p>
                            </div>
                        )}
                        <div className="flex items-center justify-between pt-2">
                            <StatusBadge status={viewReq.status} />
                            {viewReq.status === 'pending' && (
                                <div className="flex gap-2">
                                    <button onClick={() => { handleApprove(viewReq.id); setViewReq(null); }} className="px-4 py-2 bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 rounded-xl text-sm font-medium hover:bg-emerald-500/25 transition flex items-center gap-2">
                                        <Check size={14} /> Approve
                                    </button>
                                    <button onClick={() => { setViewReq(null); setRejectReq(viewReq); setRejectReason(''); }} className="px-4 py-2 bg-red-500/15 text-red-400 border border-red-500/25 rounded-xl text-sm font-medium hover:bg-red-500/25 transition flex items-center gap-2">
                                        <XCircle size={14} /> Reject
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* Reject Modal */}
            <Modal open={!!rejectReq} onClose={() => setRejectReq(null)} title="Reject Request">
                {rejectReq && (
                    <div className="space-y-4">
                        <p className="text-slate-400 text-sm">You are rejecting <strong className="text-white">{rejectReq.name}</strong>'s author request. Please provide a reason.</p>
                        <textarea
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Reason for rejection…"
                            rows={3}
                            className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-red-500/40 focus:ring-1 focus:ring-red-500/20 resize-none transition"
                        />
                        <div className="flex justify-end gap-3 pt-1">
                            <button onClick={() => setRejectReq(null)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition">Cancel</button>
                            <button onClick={handleReject} className="px-5 py-2 bg-red-500/15 text-red-400 border border-red-500/25 rounded-xl text-sm font-medium hover:bg-red-500/25 transition">
                                Reject Request
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}

/* tiny info block for the view modal */
function InfoBlock({ icon, label, value }) {
    return (
        <div className="bg-white/[0.03] rounded-xl p-3 border border-white/5">
            <div className="flex items-center gap-1.5 mb-1">
                <span className="text-cyan-500">{icon}</span>
                <span className="text-[10px] text-slate-500 uppercase font-semibold tracking-wider">{label}</span>
            </div>
            <p className="text-sm text-white font-medium">{value}</p>
        </div>
    );
}


/* ═══════════════════════════════════════════════════════════
   SHARED: SEMESTER SELECTOR + STYLED DROPDOWN
   ═══════════════════════════════════════════════════════════ */
const SEMESTERS = [
    { value: '1', label: 'Semester 1', sub: '1st Year — Sem I' },
    { value: '2', label: 'Semester 2', sub: '1st Year — Sem II' },
    { value: '3', label: 'Semester 3', sub: '2nd Year — Sem I' },
    { value: '4', label: 'Semester 4', sub: '2nd Year — Sem II' },
    { value: '5', label: 'Semester 5', sub: '3rd Year — Sem I' },
    { value: '6', label: 'Semester 6', sub: '3rd Year — Sem II' },
    { value: '7', label: 'Semester 7', sub: '4th Year — Sem I' },
    { value: '8', label: 'Semester 8', sub: '4th Year — Sem II' },
];

function StyledSelect({ value, onChange, options, icon: Icon }) {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const selected = options.find((o) => o.value === value);

    return (
        <div ref={ref} className="relative w-full sm:w-auto">
            <motion.button
                onClick={() => setOpen(!open)}
                className="w-full sm:w-auto flex items-center gap-2.5 px-4 py-2.5 bg-white/[0.04] border border-white/10 rounded-xl text-sm text-white hover:border-cyan-500/30 hover:bg-white/[0.06] transition-all min-w-0 sm:min-w-[200px] group"
                whileTap={{ scale: 0.98 }}
            >
                {Icon && <Icon size={15} className="text-cyan-400" />}
                <span className="flex-1 text-left font-medium">{selected?.label || 'Select…'}</span>
                <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
                    <ChevronDown size={14} className="text-slate-500 group-hover:text-cyan-400 transition" />
                </motion.span>
            </motion.button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, y: -8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 4, scale: 1 }}
                        exit={{ opacity: 0, y: -8, scale: 0.96 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute top-full left-0 sm:left-auto sm:right-0 z-50 mt-1 bg-[#0c1429]/95 backdrop-blur-xl border border-white/10 rounded-xl shadow-2xl shadow-black/40 overflow-hidden w-full sm:min-w-[260px]"
                    >
                        <div className="py-1.5 max-h-72 overflow-y-auto">
                            {options.map((opt) => (
                                <button
                                    key={opt.value}
                                    onClick={() => { onChange(opt.value); setOpen(false); }}
                                    className={`w-full flex items-center gap-3 px-4 py-2.5 text-left text-sm transition-all ${opt.value === value ? 'bg-cyan-500/10 text-cyan-400' : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'}`}
                                >
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.value === value ? 'bg-cyan-400 shadow-sm shadow-cyan-400/50' : 'bg-slate-600'}`} />
                                    <div className="flex-1 min-w-0">
                                        <p className="font-medium">{opt.label}</p>
                                        {opt.sub && <p className="text-[10px] text-slate-500 mt-0.5">{opt.sub}</p>}
                                    </div>
                                    {opt.value === value && <Check size={14} className="text-cyan-400 shrink-0" />}
                                </button>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}


/* ═══════════════════════════════════════════════════════════
   FEATURE 2: CURRICULUM MANAGEMENT TAB
   ═══════════════════════════════════════════════════════════ */
function CurriculumTab() {
    const [semesterNum, setSemesterNum] = useState('5');
    const [loading, setLoading] = useState(true);

    const [subjects, setSubjects] = useState([]);
    const [addModal, setAddModal] = useState(false);
    const [newSubj, setNewSubj] = useState({ name: '', code: '', credits: '3', description: '' });
    const [editSubject, setEditSubject] = useState(null);

    // Load subjects from Firestore
    useEffect(() => {
        const fetchSubjects = async () => {
            setLoading(true);
            try {
                const q = query(
                    collection(db, 'exam_subjects'),
                    where('semester', '==', parseInt(semesterNum))
                );
                const snapshot = await getDocs(q);
                const subjectsData = snapshot.docs.map(doc => ({
                    id: doc.id,
                    name: doc.data().title || '',
                    code: doc.data().code || '',
                    credits: doc.data().credits || 3,
                    description: doc.data().description || '',
                    syllabus: (doc.data().syllabusUnits || []).map((content, i) => ({
                        id: `unit_${doc.id}_${i}`,
                        title: `Unit ${i + 1}`,
                        content: content
                    })),
                    cheatsheets: doc.data().cheatsheets || [],
                    notes: doc.data().notes || [],
                    importantQuestions: doc.data().importantQuestions || [],
                    createdAt: doc.data().createdAt,
                }));
                setSubjects(subjectsData);
            } catch (error) {
                console.error('Error fetching subjects:', error);
                toast.error('Failed to load subjects');
            }
            setLoading(false);
            setEditSubject(null);
        };
        fetchSubjects();
    }, [semesterNum]);

    // Add subject to Firestore
    const handleAddSubject = async () => {
        if (!newSubj.name.trim() || !newSubj.code.trim()) { toast.error('Name and Code are required'); return; }
        try {
            const docRef = await addDoc(collection(db, 'exam_subjects'), {
                title: newSubj.name.trim(),
                code: newSubj.code.trim().toUpperCase(),
                credits: parseInt(newSubj.credits) || 3,
                description: newSubj.description.trim(),
                semester: parseInt(semesterNum),
                syllabusUnits: [],
                cheatsheets: [],
                notes: [],
                importantQuestions: [],
                createdAt: serverTimestamp(),
            });
            const subj = {
                id: docRef.id,
                name: newSubj.name.trim(),
                code: newSubj.code.trim().toUpperCase(),
                credits: parseInt(newSubj.credits) || 3,
                description: newSubj.description.trim(),
                syllabus: [],
                cheatsheets: [],
                notes: [],
                importantQuestions: [],
            };
            setSubjects([...subjects, subj]);
            setNewSubj({ name: '', code: '', credits: '3', description: '' });
            setAddModal(false);
            toast.success('Subject added!', { style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(0,212,255,0.2)' } });
        } catch (error) {
            console.error('Error adding subject:', error);
            toast.error('Failed to add subject');
        }
    };

    // Delete subject from Firestore
    const handleDeleteSubject = async (id) => {
        try {
            await deleteDoc(doc(db, 'exam_subjects', id));
            setSubjects(subjects.filter((s) => s.id !== id));
            if (editSubject?.id === id) setEditSubject(null);
            toast('Subject removed', { icon: '🗑️', style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' } });
        } catch (error) {
            console.error('Error deleting subject:', error);
            toast.error('Failed to delete subject');
        }
    };

    return (
        <div className="flex flex-col h-full">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-white">Curriculum Management</h1>
                    <p className="text-slate-400 text-sm mt-1">Manage subjects & syllabus</p>
                </div>
                <StyledSelect value={semesterNum} onChange={setSemesterNum} options={SEMESTERS} icon={GraduationCap} />
            </div>

            {/* Subject grid */}
            {loading ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-16">
                    <Loader2 size={48} className="text-cyan-500 mb-4 animate-spin" />
                    <p className="text-slate-500 text-sm">Loading subjects...</p>
                </div>
            ) : subjects.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-16">
                    <BookOpen size={48} className="text-slate-600 mb-4" />
                    <p className="text-slate-500 text-sm">No subjects added for {SEMESTERS.find(s => s.value === semesterNum)?.label}</p>
                    <button onClick={() => setAddModal(true)} className="mt-4 px-5 py-2.5 bg-cyan-500/15 text-cyan-400 border border-cyan-500/25 rounded-xl text-sm font-medium hover:bg-cyan-500/25 transition flex items-center gap-2">
                        <Plus size={16} /> Add Subject
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {subjects.map((subj) => (
                        <div
                            key={subj.id}
                            onClick={() => setEditSubject(subj)}
                            className="group bg-white/[0.02] border border-white/5 rounded-2xl p-5 cursor-pointer hover:border-cyan-500/20 hover:bg-cyan-500/[0.03] hover:shadow-lg hover:shadow-cyan-500/5 transition-all duration-200"
                        >
                            <div className="flex items-start justify-between mb-3">
                                <span className="px-2.5 py-1 bg-cyan-500/10 text-cyan-400 rounded-lg text-xs font-bold font-mono">{subj.code}</span>
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleDeleteSubject(subj.id); }}
                                    className="p-1 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-all"
                                    title="Delete"
                                >
                                    <Trash2 size={14} />
                                </button>
                            </div>
                            <h3 className="text-white font-semibold mb-1 group-hover:text-cyan-400 transition">{subj.name}</h3>
                            <p className="text-slate-500 text-xs mb-3 line-clamp-2">{subj.description || 'No description'}</p>
                            <div className="flex items-center gap-3 text-xs text-slate-500">
                                <span className="flex items-center gap-1"><CreditCard size={12} /> {subj.credits} Credits</span>
                                <span className="flex items-center gap-1"><FileText size={12} /> {subj.syllabus.length} Units</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* FAB */}
            {subjects.length > 0 && (
                <button
                    onClick={() => setAddModal(true)}
                    className="fixed bottom-4 right-4 sm:bottom-8 sm:right-8 z-30 w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-br from-cyan-500 to-blue-600 text-white rounded-full flex items-center justify-center shadow-lg shadow-cyan-500/25 hover:scale-110 hover:shadow-xl hover:shadow-cyan-500/30 transition-all duration-200"
                    title="Add Subject"
                >
                    <Plus size={24} />
                </button>
            )}

            {/* Add Subject Modal */}
            <Modal open={addModal} onClose={() => setAddModal(false)} title="Add New Subject">
                <div className="space-y-4">
                    <InputField label="Subject Name" placeholder="e.g. Data Structures" value={newSubj.name} onChange={(v) => setNewSubj({ ...newSubj, name: v })} />
                    <InputField label="Subject Code" placeholder="e.g. CS301" value={newSubj.code} onChange={(v) => setNewSubj({ ...newSubj, code: v })} />
                    <InputField label="Credits" type="number" placeholder="3" value={newSubj.credits} onChange={(v) => setNewSubj({ ...newSubj, credits: v })} />
                    <div>
                        <label className="block text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1.5">Description</label>
                        <textarea
                            rows={3}
                            placeholder="Brief description…"
                            value={newSubj.description}
                            onChange={(e) => setNewSubj({ ...newSubj, description: e.target.value })}
                            className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/20 resize-none transition"
                        />
                    </div>
                    <div className="flex justify-end gap-3 pt-2">
                        <button onClick={() => setAddModal(false)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition">Cancel</button>
                        <NeonButton onClick={handleAddSubject}>Add Subject</NeonButton>
                    </div>
                </div>
            </Modal>

            {/* Edit slide panel */}
            <SlidePanel open={!!editSubject} onClose={() => setEditSubject(null)} title={editSubject ? `${editSubject.code} — ${editSubject.name}` : ''}>
                {editSubject && (
                    <SubjectEditor
                        subject={editSubject}
                        onSave={async (updated) => {
                            try {
                                // Convert syllabus array back to syllabusUnits array of strings
                                const syllabusUnits = updated.syllabus.map(unit =>
                                    unit.title !== `Unit ${updated.syllabus.indexOf(unit) + 1}`
                                        ? `${unit.title}: ${unit.content}`
                                        : unit.content
                                );
                                await updateDoc(doc(db, 'exam_subjects', updated.id), {
                                    title: updated.name,
                                    code: updated.code,
                                    credits: updated.credits,
                                    description: updated.description,
                                    syllabusUnits: syllabusUnits,
                                });
                                const newList = subjects.map((s) => s.id === updated.id ? updated : s);
                                setSubjects(newList);
                                setEditSubject(updated);
                                toast.success('Saved!', { style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(0,212,255,0.2)' } });
                            } catch (error) {
                                console.error('Error updating subject:', error);
                                toast.error('Failed to save changes');
                            }
                        }}
                    />
                )}
            </SlidePanel>
        </div>
    );
}

/* ── Subject Editor (inside slide panel) ── */
function SubjectEditor({ subject, onSave }) {
    const [syllabus, setSyllabus] = useState(subject.syllabus || []);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        setSyllabus(subject.syllabus || []);
    }, [subject.id]);

    const handleSave = () => {
        setSaving(true);
        setTimeout(() => {
            onSave({ ...subject, syllabus });
            setSaving(false);
        }, 500);
    };

    return (
        <div className="space-y-5">
            <SyllabusEditor syllabus={syllabus} setSyllabus={setSyllabus} />

            {/* Save */}
            <button
                onClick={handleSave}
                disabled={saving}
                className="w-full py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-xl font-semibold text-sm hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
            >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                {saving ? 'Saving…' : 'Save Changes'}
            </button>
        </div>
    );
}

/* ── Syllabus editor ── */
function SyllabusEditor({ syllabus, setSyllabus }) {
    const [count, setCount] = useState(5);
    const [openUnit, setOpenUnit] = useState(null);

    const generate = () => {
        const n = Math.max(1, Math.min(10, count));
        const generated = Array.from({ length: n }, (_, i) => ({
            id: `unit_${Date.now()}_${i}`,
            title: `Unit ${i + 1}`,
            content: '',
        }));
        setSyllabus(generated);
        setOpenUnit(generated[0]?.id || null);
    };

    const updateUnit = (id, field, value) => {
        setSyllabus((prev) => prev.map((u) => u.id === id ? { ...u, [field]: value } : u));
    };

    const removeUnit = (id) => {
        setSyllabus((prev) => prev.filter((u) => u.id !== id));
        if (openUnit === id) setOpenUnit(null);
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1">
                    <label className="block text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1.5">Number of Units</label>
                    <input
                        type="number"
                        min={1}
                        max={10}
                        value={count}
                        onChange={(e) => setCount(parseInt(e.target.value) || 1)}
                        className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500/40 transition"
                    />
                </div>
                <button onClick={generate} className="w-full sm:w-auto px-4 py-2 bg-cyan-500/15 text-cyan-400 border border-cyan-500/25 rounded-xl text-sm font-medium hover:bg-cyan-500/25 transition flex items-center justify-center gap-1.5 whitespace-nowrap">
                    <Sparkles size={14} /> Generate
                </button>
            </div>

            {syllabus.length === 0 && <p className="text-sm text-slate-500 text-center py-6">Click Generate to create syllabus units</p>}

            <div className="space-y-2">
                {syllabus.map((unit) => (
                    <div key={unit.id} className="bg-white/[0.02] border border-white/5 rounded-xl overflow-hidden hover:border-cyan-500/10 transition">
                        <button
                            onClick={() => setOpenUnit(openUnit === unit.id ? null : unit.id)}
                            className="w-full flex items-center justify-between px-4 py-3 text-left"
                        >
                            <div className="flex items-center gap-2">
                                <ChevronRight size={14} className={`text-slate-500 transition-transform duration-200 ${openUnit === unit.id ? 'rotate-90' : ''}`} />
                                <input
                                    value={unit.title}
                                    onChange={(e) => updateUnit(unit.id, 'title', e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="bg-transparent text-white text-sm font-semibold focus:outline-none border-b border-transparent focus:border-cyan-500/40 transition"
                                />
                            </div>
                            <button onClick={(e) => { e.stopPropagation(); removeUnit(unit.id); }} className="p-1 rounded text-slate-600 hover:text-red-400 transition">
                                <Trash2 size={13} />
                            </button>
                        </button>
                        {openUnit === unit.id && (
                            <div className="px-4 pb-4">
                                <textarea
                                    rows={4}
                                    placeholder="Enter syllabus content for this unit…"
                                    value={unit.content}
                                    onChange={(e) => updateUnit(unit.id, 'content', e.target.value)}
                                    className="w-full px-3 py-2 bg-white/[0.03] border border-white/5 rounded-lg text-sm text-white placeholder-slate-600 focus:outline-none focus:border-cyan-500/30 resize-none transition"
                                />
                            </div>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}


/* ═══════════════════════════════════════════════════════════
   FEATURE 3: OLD PAPERS MANAGEMENT TAB
   ═══════════════════════════════════════════════════════════ */
function OldPapersTab() {
    const [semesterNum, setSemesterNum] = useState('5');
    const [paperTitle, setPaperTitle] = useState('');
    const [subjects, setSubjects] = useState([]);
    const [selectedSubjectId, setSelectedSubjectId] = useState('');
    const [selectedFile, setSelectedFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [subjectsLoading, setSubjectsLoading] = useState(true);
    const [papers, setPapers] = useState([]);

    useEffect(() => {
        const fetchSubjects = async () => {
            setSubjectsLoading(true);
            try {
                const sem = Number.parseInt(semesterNum, 10);
                const subjectsQuery = query(
                    collection(db, 'exam_subjects'),
                    where('semester', '==', sem)
                );
                const subjectsSnapshot = await getDocs(subjectsQuery);
                const loadedSubjects = subjectsSnapshot.docs.map((subjectDoc) => ({
                    id: subjectDoc.id,
                    title: subjectDoc.data().title || 'Untitled Subject',
                    code: (subjectDoc.data().code || '').toUpperCase(),
                    notes: Array.isArray(subjectDoc.data().notes) ? subjectDoc.data().notes : [],
                    updatedAt: subjectDoc.data().updatedAt,
                    createdAt: subjectDoc.data().createdAt,
                }));

                setSubjects(loadedSubjects);
                setSelectedSubjectId((prev) => {
                    const stillValid = loadedSubjects.some((subject) => subject.id === prev);
                    return stillValid ? prev : (loadedSubjects[0]?.id || '');
                });
            } catch (error) {
                console.error('Error fetching subjects:', error);
                toast.error('Failed to load subjects for this semester');
                setSubjects([]);
                setSelectedSubjectId('');
            } finally {
                setSubjectsLoading(false);
            }
        };

        fetchSubjects();
    }, [semesterNum]);

    const fetchPapers = useCallback(async () => {
        setLoading(true);
        try {
            const papersData = [];

            if (!selectedSubjectId) {
                setPapers([]);
                return;
            }

            const selectedDocRef = doc(db, 'exam_subjects', selectedSubjectId);
            const selectedDocSnap = await getDoc(selectedDocRef);
            if (!selectedDocSnap.exists()) {
                setPapers([]);
                return;
            }

            const subjectData = selectedDocSnap.data();
            const selectedSemester = Number.parseInt(semesterNum, 10);
            if (Number.parseInt(subjectData.semester, 10) !== selectedSemester) {
                setPapers([]);
                return;
            }

            const subjectNotes = Array.isArray(subjectData.notes) ? subjectData.notes : [];
            subjectNotes.forEach((noteUrl, idx) => {
                if (typeof noteUrl !== 'string' || !noteUrl.trim()) return;

                const fileName = decodeURIComponent((noteUrl.split('/').pop() || '').split('?')[0] || 'uploaded-paper');
                papersData.push({
                    id: `${selectedDocSnap.id}_${idx}`,
                    subjectId: selectedDocSnap.id,
                    subjectCode: (subjectData.code || '').toUpperCase(),
                    subjectTitle: subjectData.title || 'Untitled Subject',
                    title: fileName,
                    fileName,
                    paperUrl: noteUrl,
                    uploadedAt: subjectData.updatedAt || subjectData.createdAt || null,
                });
            });

            papersData.sort((a, b) => {
                const aTime = a.uploadedAt?.seconds || 0;
                const bTime = b.uploadedAt?.seconds || 0;
                return bTime - aTime;
            });

            setPapers(papersData);
        } catch (error) {
            console.error('Error loading paper links from notes:', error);
            toast.error('Failed to load old papers');
            setPapers([]);
        } finally {
            setLoading(false);
        }
    }, [semesterNum, selectedSubjectId]);

    useEffect(() => {
        fetchPapers();
    }, [fetchPapers]);

    const handleUpload = async () => {
        if (!selectedFile) {
            toast.error('Please select a paper file');
            return;
        }

        if (!selectedSubjectId) {
            toast.error('Please select a subject from Firebase subjects list');
            return;
        }

        setUploading(true);
        try {
            const selectedSubject = subjects.find((subject) => subject.id === selectedSubjectId);
            if (!selectedSubject) {
                toast.error('Selected subject is invalid. Please pick again.');
                return;
            }

            const bucket = import.meta.env.VITE_SUPABASE_PAPERS_BUCKET || 'MVGR';
            const safeFileName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
            const safeCode = selectedSubject.code || 'UNKNOWN';
            const storagePath = `semester-${semesterNum}/${safeCode}/${selectedSubject.id}/${Date.now()}-${safeFileName}`;

            const { error: uploadError } = await supabase.storage
                .from(bucket)
                .upload(storagePath, selectedFile, {
                    cacheControl: '3600',
                    upsert: false,
                    contentType: selectedFile.type || undefined,
                });

            if (uploadError) {
                throw uploadError;
            }

            const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath);
            const publicUrl = data?.publicUrl;
            if (!publicUrl) {
                throw new Error('Failed to generate public URL for uploaded paper');
            }

            const selectedDocRef = doc(db, 'exam_subjects', selectedSubject.id);
            const selectedDocSnap = await getDoc(selectedDocRef);
            if (!selectedDocSnap.exists()) {
                throw new Error('Selected subject not found in Firebase');
            }

            const selectedDocData = selectedDocSnap.data();
            const docSemester = Number.parseInt(selectedDocData.semester, 10);
            const currentSemester = Number.parseInt(semesterNum, 10);
            const docCode = (selectedDocData.code || '').toUpperCase();
            if (docSemester !== currentSemester || docCode !== safeCode) {
                throw new Error('Subject/semester/code mismatch. Please reselect the correct subject.');
            }

            await updateDoc(selectedDocRef, {
                notes: arrayUnion(publicUrl),
                updatedAt: serverTimestamp(),
            });

            setPaperTitle('');
            setSelectedFile(null);
            toast.success('Paper uploaded and URL saved into subject notes!');
            await fetchPapers();
        } catch (error) {
            console.error('Paper upload failed:', error);
            toast.error(error?.message || 'Failed to upload paper');
        } finally {
            setUploading(false);
        }
    };

    const handleDeletePaper = async (paper) => {
        try {
            const subjectRef = doc(db, 'exam_subjects', paper.subjectId);
            const subjectSnap = await getDoc(subjectRef);
            if (subjectSnap.exists()) {
                const currentNotes = Array.isArray(subjectSnap.data().notes) ? subjectSnap.data().notes : [];
                const updatedNotes = currentNotes.filter((noteUrl) => noteUrl !== paper.paperUrl);
                await updateDoc(subjectRef, {
                    notes: updatedNotes,
                    updatedAt: serverTimestamp(),
                });
            }

            const bucket = import.meta.env.VITE_SUPABASE_PAPERS_BUCKET || 'MVGR';
            const pathMatch = paper.paperUrl.match(/\/object\/public\/[^/]+\/(.+?)(\?.*)?$/);
            const decodedPath = pathMatch?.[1] ? decodeURIComponent(pathMatch[1]) : null;
            if (decodedPath) {
                const { error: removeError } = await supabase.storage.from(bucket).remove([decodedPath]);
                if (removeError) {
                    console.warn('Supabase file removal warning:', removeError);
                }
            }

            setPapers((prev) => prev.filter((item) => item.id !== paper.id));
            toast('Paper deleted', { icon: '🗑️', style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' } });
        } catch (error) {
            console.error('Delete failed:', error);
            toast.error('Failed to delete paper');
        }
    };

    return (
        <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-white">Old Papers Library</h1>
                    <p className="text-slate-400 text-sm mt-1">Upload papers to Supabase and attach links in Firebase by semester</p>
                </div>
                <div className="flex gap-3 flex-wrap">
                    <StyledSelect value={semesterNum} onChange={setSemesterNum} options={SEMESTERS} icon={BookOpen} />
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                <div className="xl:col-span-1 bg-white/[0.02] border border-white/5 rounded-2xl p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-cyan-400 uppercase tracking-wider">Upload Paper</h3>

                    <InputField
                        label="Paper Title"
                        placeholder="e.g. Mid-1 2024"
                        value={paperTitle}
                        onChange={setPaperTitle}
                    />

                    <div>
                        <label className="block text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">Subject</label>
                        {subjectsLoading ? (
                            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-400">
                                <Loader2 size={15} className="animate-spin text-cyan-400" />
                                Loading Firebase subjects...
                            </div>
                        ) : subjects.length > 0 ? (
                            <div className="grid grid-cols-1 gap-2 max-h-52 overflow-y-auto mb-2">
                                {subjects.map((subject) => {
                                    const selected = selectedSubjectId === subject.id;
                                    return (
                                        <button
                                            key={subject.id}
                                            onClick={() => setSelectedSubjectId(subject.id)}
                                            className={`text-left px-3.5 py-2.5 rounded-xl border text-sm transition-all ${selected ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400' : 'bg-white/[0.02] border-white/5 text-slate-300 hover:border-cyan-500/15 hover:bg-white/[0.04]'}`}
                                        >
                                            <span className="font-medium">{subject.title}</span>
                                            <span className="ml-2 text-xs text-slate-500 font-mono">{subject.code || 'NO-CODE'}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-300">
                                No subjects found in Firebase for this semester.
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="block text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1.5">Paper File</label>
                        <input
                            type="file"
                            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                            onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                            className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-500/15 file:px-3 file:py-1.5 file:text-cyan-400 file:text-xs file:font-semibold hover:border-cyan-500/30 transition"
                        />
                        {selectedFile && (
                            <p className="mt-2 text-xs text-slate-500 truncate">{selectedFile.name}</p>
                        )}
                    </div>

                    <button
                        onClick={handleUpload}
                        disabled={uploading || !selectedFile || !selectedSubjectId || subjectsLoading || subjects.length === 0}
                        className="w-full py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-xl font-semibold text-sm hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
                    >
                        {uploading ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
                        {uploading ? 'Uploading…' : 'Upload to Supabase'}
                    </button>

                    <p className="text-xs text-slate-500 leading-relaxed">
                        Supabase public URL is stored in <span className="text-slate-300">exam_subjects.notes</span> for semester {semesterNum}.
                    </p>
                </div>

                <div className="xl:col-span-2 bg-white/[0.02] border border-white/5 rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
                        <h3 className="text-sm font-semibold uppercase tracking-wider text-cyan-400">Uploaded Papers</h3>
                        <span className="text-xs text-slate-500">{papers.length} item{papers.length !== 1 ? 's' : ''}</span>
                    </div>

                    {loading ? (
                        <div className="py-16 text-center">
                            <Loader2 size={36} className="mx-auto text-cyan-500 animate-spin mb-3" />
                            <p className="text-sm text-slate-500">Loading papers...</p>
                        </div>
                    ) : papers.length === 0 ? (
                        <div className="py-16 text-center">
                            <FileText size={36} className="mx-auto text-slate-600 mb-3" />
                            <p className="text-sm text-slate-500">No papers found for the selected subject in Semester {semesterNum}</p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead>
                                    <tr className="border-b border-white/5">
                                        <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Title</th>
                                        <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Code</th>
                                        <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider hidden md:table-cell">Subject</th>
                                        <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider hidden md:table-cell">Uploaded</th>
                                        <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {papers.map((paper) => (
                                        <tr key={paper.id} className="border-b border-white/[0.03] hover:bg-white/[0.02] transition">
                                            <td className="px-5 py-3.5">
                                                <p className="text-white font-medium truncate max-w-[280px]">{paper.title || paper.fileName}</p>
                                                <p className="text-xs text-slate-500 truncate max-w-[280px]">{paper.fileName}</p>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                {paper.subjectCode ? (
                                                    <span className="px-2 py-0.5 bg-cyan-500/10 text-cyan-400 rounded text-xs font-bold font-mono">{paper.subjectCode}</span>
                                                ) : (
                                                    <span className="text-slate-600">—</span>
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5 text-slate-300 hidden md:table-cell">{paper.subjectTitle || '—'}</td>
                                            <td className="px-5 py-3.5 text-slate-400 hidden md:table-cell">
                                                {paper.uploadedAt?.seconds
                                                    ? new Date(paper.uploadedAt.seconds * 1000).toLocaleString('en-IN')
                                                    : '—'}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center justify-end gap-2">
                                                    <a
                                                        href={paper.paperUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-400 hover:bg-cyan-500/10 transition"
                                                        title="Open"
                                                    >
                                                        <ExternalLink size={15} />
                                                    </a>
                                                    <a
                                                        href={paper.paperUrl}
                                                        download
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 transition"
                                                        title="Download"
                                                    >
                                                        <Download size={15} />
                                                    </a>
                                                    <button
                                                        onClick={() => handleDeletePaper(paper)}
                                                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                                                        title="Delete"
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}


/* ═══════════════════════════════════════════════════════════
   FEATURE 4: ACADEMIC CALENDAR TAB
   ═══════════════════════════════════════════════════════════ */
function AcademicCalendarTab() {
    const [semesterNum, setSemesterNum] = useState('5');
    const [examType, setExamType] = useState('mid1');
    const [saving, setSaving] = useState(false);
    const [addModal, setAddModal] = useState(false);
    const [subjectsLoading, setSubjectsLoading] = useState(true);
    const [schedulesLoading, setSchedulesLoading] = useState(true);

    // Schedule entries: array of { id, subject, code, date, time }
    const [schedule, setSchedule] = useState([]);
    const [savedSchedules, setSavedSchedules] = useState([]);
    // Subjects from curriculum for dropdown
    const [availableSubjects, setAvailableSubjects] = useState([]);
    // New entry form
    const [newEntry, setNewEntry] = useState({ subject: '', code: '', date: '', time: '' });

    const EXAM_TYPES = [
        { key: 'mid1', label: 'Mid-Term 1', color: 'amber' },
        { key: 'mid2', label: 'Mid-Term 2', color: 'orange' },
        { key: 'semester', label: 'Semester Exam', color: 'red' },
    ];

    const activeExam = EXAM_TYPES.find((e) => e.key === examType) || EXAM_TYPES[0];

    const sortSchedules = (entries) => {
        return [...entries].sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
    };

    useEffect(() => {
        const fetchSchedules = async () => {
            setSchedulesLoading(true);
            try {
                const schedulesQuery = query(
                    collection(db, 'exam_schedules'),
                    where('semester', '==', parseInt(semesterNum, 10))
                );
                const snapshot = await getDocs(schedulesQuery);
                const entries = snapshot.docs.map((scheduleDoc) => ({
                    id: scheduleDoc.id,
                    subject: scheduleDoc.data().subject || '',
                    code: scheduleDoc.data().code || '',
                    date: scheduleDoc.data().date || '',
                    time: scheduleDoc.data().time || '',
                    examType: scheduleDoc.data().examType || '',
                }));
                setSavedSchedules(entries);
            } catch (error) {
                console.error('Error fetching schedules:', error);
                setSavedSchedules([]);
                toast.error('Failed to load schedules from Firebase');
            } finally {
                setSchedulesLoading(false);
            }
        };

        fetchSchedules();
    }, [semesterNum]);

    useEffect(() => {
        setSchedule(sortSchedules(savedSchedules.filter((entry) => entry.examType === examType)));
    }, [savedSchedules, examType]);

    useEffect(() => {
        const fetchSubjects = async () => {
            setSubjectsLoading(true);
            try {
                const subjectsQuery = query(
                    collection(db, 'exam_subjects'),
                    where('semester', '==', parseInt(semesterNum, 10))
                );
                const snapshot = await getDocs(subjectsQuery);
                const subjects = snapshot.docs.map((subjectDoc) => ({
                    id: subjectDoc.id,
                    name: subjectDoc.data().title || '',
                    code: subjectDoc.data().code || '',
                }));
                setAvailableSubjects(subjects);
            } catch (error) {
                console.error('Error fetching exam subjects:', error);
                setAvailableSubjects([]);
                toast.error('Failed to load Firebase subjects');
            } finally {
                setSubjectsLoading(false);
            }
        };

        fetchSubjects();
    }, [semesterNum]);

    const persist = (updated) => {
        setSchedule(sortSchedules(updated));
    };

    // Add entry
    const handleAddEntry = () => {
        if (!newEntry.subject.trim() || !newEntry.code.trim()) { toast.error('Select a Firebase subject first'); return; }
        if (!newEntry.date) { toast.error('Date is required'); return; }
        if (!newEntry.time) { toast.error('Time is required'); return; }
        const entry = {
            id: Date.now(),
            subject: newEntry.subject.trim(),
            code: newEntry.code.trim().toUpperCase(),
            date: newEntry.date,
            time: newEntry.time,
            examType,
        };
        const updated = [...schedule, entry];
        persist(updated);
        setNewEntry({ subject: '', code: '', date: '', time: '' });
        setAddModal(false);
        toast.success('Exam scheduled!', { style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(0,212,255,0.2)' } });
    };

    const handleDeleteEntry = (id) => {
        persist(schedule.filter((e) => e.id !== id));
        toast('Entry removed', { icon: '🗑️', style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' } });
    };

    const handleSelectSubject = (subj) => {
        setNewEntry({ ...newEntry, subject: subj.name, code: subj.code });
    };

    // Save all
    const handleSaveAll = async () => {
        setSaving(true);
        try {
            const batch = writeBatch(db);
            const existingSchedulesQuery = query(
                collection(db, 'exam_schedules'),
                where('semester', '==', parseInt(semesterNum, 10)),
                where('examType', '==', examType)
            );
            const existingSnapshot = await getDocs(existingSchedulesQuery);
            existingSnapshot.forEach((scheduleDoc) => {
                batch.delete(scheduleDoc.ref);
            });

            schedule.forEach((entry) => {
                const newRef = doc(collection(db, 'exam_schedules'));
                batch.set(newRef, {
                    subject: entry.subject,
                    code: entry.code,
                    date: entry.date,
                    time: entry.time,
                    examType,
                    semester: parseInt(semesterNum, 10),
                    createdAt: serverTimestamp(),
                });
            });

            await batch.commit();

            const refreshedSchedulesQuery = query(
                collection(db, 'exam_schedules'),
                where('semester', '==', parseInt(semesterNum, 10))
            );
            const refreshedSnapshot = await getDocs(refreshedSchedulesQuery);
            const refreshedEntries = refreshedSnapshot.docs.map((scheduleDoc) => ({
                id: scheduleDoc.id,
                subject: scheduleDoc.data().subject || '',
                code: scheduleDoc.data().code || '',
                date: scheduleDoc.data().date || '',
                time: scheduleDoc.data().time || '',
                examType: scheduleDoc.data().examType || '',
            }));
            setSavedSchedules(refreshedEntries);
            toast.success('Schedule saved to Firebase!', { style: { background: '#0f172a', color: '#fff', border: '1px solid rgba(0,212,255,0.2)' } });
        } catch (error) {
            console.error('Error saving schedules:', error);
            toast.error('Failed to save schedule to Firebase');
        } finally {
            setSaving(false);
        }
    };

    const examColorClass = activeExam.color === 'amber' ? 'text-amber-400' : activeExam.color === 'orange' ? 'text-orange-400' : 'text-red-400';
    const examBgClass = activeExam.color === 'amber' ? 'bg-amber-500' : activeExam.color === 'orange' ? 'bg-orange-500' : 'bg-red-500';

    return (
        <div>
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-white">Exam Schedule</h1>
                    <p className="text-slate-400 text-sm mt-1">Schedule exams per subject with date & time</p>
                </div>
                <StyledSelect value={semesterNum} onChange={setSemesterNum} options={SEMESTERS} icon={GraduationCap} />
            </div>

            {/* Exam Type Tabs */}
            <div className="flex gap-2 mb-6 bg-white/[0.02] border border-white/5 rounded-xl p-1.5">
                {EXAM_TYPES.map((ex) => {
                    const active = examType === ex.key;
                    const dotColor = ex.color === 'amber' ? 'bg-amber-400' : ex.color === 'orange' ? 'bg-orange-400' : 'bg-red-400';
                    return (
                        <button
                            key={ex.key}
                            onClick={() => setExamType(ex.key)}
                            className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold transition-all ${active ? 'bg-white/[0.06] text-white shadow-sm border border-white/10' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                            <span className={`w-2 h-2 rounded-full ${active ? dotColor : 'bg-slate-600'}`} />
                            {ex.label}
                        </button>
                    );
                })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left: Schedule Table */}
                <div className="lg:col-span-2">
                    <div className="bg-white/[0.02] border border-white/5 rounded-2xl overflow-hidden">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
                            <h3 className={`text-sm font-semibold uppercase tracking-wider flex items-center gap-2 ${examColorClass}`}>
                                <Calendar size={14} /> {activeExam.label} — {SEMESTERS.find(s => s.value === semesterNum)?.label}
                            </h3>
                            <button
                                onClick={() => { setNewEntry({ subject: '', code: '', date: '', time: '' }); setAddModal(true); }}
                                disabled={subjectsLoading || availableSubjects.length === 0}
                                className="px-3 py-1.5 bg-cyan-500/15 text-cyan-400 border border-cyan-500/25 rounded-lg text-xs font-medium hover:bg-cyan-500/25 transition flex items-center gap-1.5"
                            >
                                <Plus size={14} /> Add Subject Exam
                            </button>
                        </div>

                        {schedulesLoading ? (
                            <div className="flex flex-col items-center justify-center py-16 text-center">
                                <Loader2 size={40} className="text-cyan-500 mb-3 animate-spin" />
                                <p className="text-slate-500 text-sm">Loading schedules from Firebase...</p>
                            </div>
                        ) : schedule.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 text-center">
                                <Calendar size={40} className="text-slate-600 mb-3" />
                                <p className="text-slate-500 text-sm">No exams scheduled for {activeExam.label}</p>
                                <p className="text-slate-600 text-xs mt-1">Click "Add Subject Exam" to get started</p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead>
                                        <tr className="border-b border-white/5">
                                            <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">#</th>
                                            <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Subject</th>
                                            <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Code</th>
                                            <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Date</th>
                                            <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider">Time</th>
                                            <th className="px-5 py-3 text-xs font-semibold text-slate-400 uppercase tracking-wider text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {schedule.map((entry, idx) => (
                                            <tr key={entry.id} className="border-b border-white/[0.03] hover:bg-white/[0.02] transition group">
                                                <td className="px-5 py-3 text-slate-500 font-mono text-xs">{idx + 1}</td>
                                                <td className="px-5 py-3 font-medium text-white">{entry.subject}</td>
                                                <td className="px-5 py-3">
                                                    {entry.code ? (
                                                        <span className="px-2 py-0.5 bg-cyan-500/10 text-cyan-400 rounded text-xs font-bold font-mono">{entry.code}</span>
                                                    ) : <span className="text-slate-600">—</span>}
                                                </td>
                                                <td className="px-5 py-3 text-slate-300">{formatDateNice(entry.date)}</td>
                                                <td className="px-5 py-3">
                                                    <span className="inline-flex items-center gap-1.5 text-slate-300">
                                                        <Clock size={12} className="text-slate-500" />
                                                        {formatTime(entry.time)}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3 text-right">
                                                    <button
                                                        onClick={() => handleDeleteEntry(entry.id)}
                                                        className="p-1.5 rounded-lg text-slate-600 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-all"
                                                        title="Remove"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                        {/* Save all button */}
                        {schedule.length > 0 && (
                            <div className="px-5 py-3 border-t border-white/5">
                                <button
                                    onClick={handleSaveAll}
                                    disabled={saving}
                                    className="w-full py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-xl font-semibold text-sm hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-60 flex items-center justify-center gap-2"
                                >
                                    {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                                    {saving ? 'Saving…' : 'Save Schedule'}
                                </button>
                            </div>
                        )}

                        {!subjectsLoading && availableSubjects.length === 0 && (
                            <div className="px-5 py-4 border-t border-white/5 text-xs text-amber-400 bg-amber-500/5">
                                No Firebase subjects found for this semester. Add subjects in Curriculum first, then schedule them here.
                            </div>
                        )}
                    </div>
                </div>

                {/* Right: Summary & Quick Stats */}
                <div className="space-y-5">
                    {/* Stats card */}
                    <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-5">
                        <h3 className="text-sm font-semibold text-cyan-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                            <BarChart3 size={14} /> Quick Summary
                        </h3>
                        <div className="space-y-3">
                            {EXAM_TYPES.map((ex) => {
                                const count = savedSchedules.filter((entry) => entry.examType === ex.key).length;
                                const dotColor = ex.color === 'amber' ? 'bg-amber-500' : ex.color === 'orange' ? 'bg-orange-500' : 'bg-red-500';
                                const textColor = ex.color === 'amber' ? 'text-amber-400' : ex.color === 'orange' ? 'text-orange-400' : 'text-red-400';
                                return (
                                    <div key={ex.key} className="flex items-center gap-3 bg-white/[0.02] rounded-xl px-4 py-3 border border-white/5">
                                        <div className={`w-2 h-8 rounded-full ${dotColor}`} />
                                        <div className="flex-1">
                                            <p className="text-sm font-medium text-white">{ex.label}</p>
                                            <p className="text-xs text-slate-500">{count} subject{count !== 1 ? 's' : ''} scheduled</p>
                                        </div>
                                        <span className={`text-lg font-bold ${textColor}`}>{count}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* Upcoming exams (next 3) */}
                    <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-5">
                        <h3 className="text-sm font-semibold text-cyan-400 uppercase tracking-wider mb-4 flex items-center gap-2">
                            <Clock size={14} /> Upcoming Exams
                        </h3>
                        {(() => {
                            const allExams = savedSchedules.map((entry) => {
                                const matchingType = EXAM_TYPES.find((ex) => ex.key === entry.examType);
                                return {
                                    ...entry,
                                    examType: matchingType?.label || entry.examType,
                                    color: matchingType?.color || 'amber',
                                };
                            });
                            const today = new Date().toISOString().split('T')[0];
                            const upcoming = allExams
                                .filter((e) => e.date >= today)
                                .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))
                                .slice(0, 4);

                            if (upcoming.length === 0) {
                                return <p className="text-sm text-slate-500 text-center py-4">No upcoming exams</p>;
                            }

                            return (
                                <div className="space-y-2.5">
                                    {upcoming.map((e) => {
                                        const dotColor = e.color === 'amber' ? 'bg-amber-400' : e.color === 'orange' ? 'bg-orange-400' : 'bg-red-400';
                                        return (
                                            <div key={e.id} className="flex items-start gap-3 bg-white/[0.02] rounded-xl px-3.5 py-3 border border-white/5">
                                                <div className={`w-1.5 h-1.5 rounded-full mt-1.5 ${dotColor}`} />
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium text-white truncate">{e.subject}</p>
                                                    <p className="text-xs text-slate-500">{e.examType} · {formatDateNice(e.date)} · {formatTime(e.time)}</p>
                                                </div>
                                                <span className="text-[10px] text-slate-500 whitespace-nowrap mt-0.5">{daysFromNow(e.date)}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        })()}
                    </div>
                </div>
            </div>

            {/* Add Exam Modal */}
            <Modal open={addModal} onClose={() => setAddModal(false)} title={`Schedule — ${activeExam.label}`}>
                <div className="space-y-4">
                    {/* Subject selection */}
                    <div>
                        <label className="block text-xs text-slate-400 font-semibold uppercase tracking-wider mb-2">Subject</label>
                        {subjectsLoading ? (
                            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-slate-400">
                                <Loader2 size={15} className="animate-spin text-cyan-400" />
                                Loading Firebase subjects...
                            </div>
                        ) : availableSubjects.length > 0 ? (
                            <div className="grid grid-cols-1 gap-2 max-h-52 overflow-y-auto mb-2">
                                {availableSubjects.map((subj) => {
                                    const selected = newEntry.subject === subj.name && newEntry.code === subj.code;
                                    return (
                                        <button
                                            key={subj.id}
                                            onClick={() => handleSelectSubject(subj)}
                                            className={`text-left px-3.5 py-2.5 rounded-xl border text-sm transition-all ${selected ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-400' : 'bg-white/[0.02] border-white/5 text-slate-300 hover:border-cyan-500/15 hover:bg-white/[0.04]'}`}
                                        >
                                            <span className="font-medium">{subj.name}</span>
                                            <span className="ml-2 text-xs text-slate-500 font-mono">{subj.code}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-300">
                                No Firebase subjects are available for this semester. Add them in Curriculum before scheduling exams.
                            </div>
                        )}
                    </div>

                    {/* Date & Time */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1.5">Date</label>
                            <input
                                type="date"
                                value={newEntry.date}
                                onChange={(e) => setNewEntry({ ...newEntry, date: e.target.value })}
                                className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/20 transition [color-scheme:dark]"
                            />
                        </div>
                        <div>
                            <label className="block text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1.5">Time</label>
                            <input
                                type="time"
                                value={newEntry.time}
                                onChange={(e) => setNewEntry({ ...newEntry, time: e.target.value })}
                                className="w-full px-3 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/20 transition [color-scheme:dark]"
                            />
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex justify-end gap-3 pt-2">
                        <button onClick={() => setAddModal(false)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition">Cancel</button>
                        <button
                            onClick={handleAddEntry}
                            disabled={subjectsLoading || availableSubjects.length === 0 || !newEntry.subject}
                            className="px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/25 hover:scale-[1.02] active:scale-[0.98] transition-all"
                        >
                            Schedule Exam
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}

function formatDateNice(dateStr) {
    try {
        return new Date(dateStr).toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    } catch { return dateStr; }
}

function formatTime(timeStr) {
    try {
        const [h, m] = timeStr.split(':');
        const hour = parseInt(h);
        const ampm = hour >= 12 ? 'PM' : 'AM';
        const h12 = hour % 12 || 12;
        return `${h12}:${m} ${ampm}`;
    } catch { return timeStr; }
}

function daysFromNow(dateStr) {
    const diff = Math.ceil((new Date(dateStr) - new Date()) / (1000 * 60 * 60 * 24));
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff > 0) return `in ${diff}d`;
    return `${Math.abs(diff)}d ago`;
}


/* ═══════════════════════════════════════════════════════════
   SHARED UI COMPONENTS
   ═══════════════════════════════════════════════════════════ */
function InputField({ label, value, onChange, placeholder, type = 'text' }) {
    return (
        <div>
            <label className="block text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1.5">{label}</label>
            <input
                type={type}
                placeholder={placeholder}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/40 focus:ring-1 focus:ring-cyan-500/20 transition"
            />
        </div>
    );
}

function NeonButton({ onClick, children, disabled }) {
    return (
        <button
            onClick={onClick}
            disabled={disabled}
            className="px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg hover:shadow-cyan-500/25 hover:scale-[1.02] active:scale-[0.98] transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
        >
            {children}
        </button>
    );
}


/* ═══════════════════════════════════════════════════════════
   MAIN: ADMIN DASHBOARD
   ═══════════════════════════════════════════════════════════ */
const SIDEBAR_ITEMS = [
    { key: 'requests', label: 'Author Requests', icon: Users },
    { key: 'curriculum', label: 'Curriculum', icon: BookOpen },
    { key: 'oldPapers', label: 'Old Papers', icon: FileText },
    { key: 'calendar', label: 'Academic Calendar', icon: Calendar },
];

function AdminDashboard() {
    const [activeTab, setActiveTab] = useState('requests');
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [searchGlobal, setSearchGlobal] = useState('');

    // Close sidebar on tab change (mobile)
    const handleTabChange = (key) => {
        setActiveTab(key);
        setSidebarOpen(false);
    };

    return (
        <div className="min-h-screen bg-[#020617] text-white relative overflow-hidden">
            {/* Ambient background glow */}
            <div className="fixed inset-0 pointer-events-none z-0">
                <div className="absolute w-[700px] h-[700px] -top-[15%] -left-[10%] bg-cyan-500/[0.04] rounded-full blur-[120px]" />
                <div className="absolute w-[500px] h-[500px] bottom-[10%] right-[-5%] bg-blue-600/[0.04] rounded-full blur-[100px]" />
            </div>

            {/* Toast provider */}
            <Toaster position="top-right" toastOptions={{ duration: 3000 }} />

            {/* ── TOP NAVBAR ── */}
            <nav className="fixed top-0 left-0 right-0 z-40 h-16 bg-[#0b1120]/80 backdrop-blur-xl border-b border-white/5 flex items-center px-4 lg:px-6">
                {/* Hamburger (mobile) */}
                <button
                    onClick={() => setSidebarOpen(!sidebarOpen)}
                    className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition mr-2"
                >
                    <Menu size={20} />
                </button>

                {/* Logo */}
                <div className="flex items-center gap-2.5 mr-8">
                    <div className="w-8 h-8 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-lg flex items-center justify-center shadow-lg shadow-cyan-500/20">
                        <Sparkles size={16} className="text-white" />
                    </div>
                    <span className="text-lg font-bold tracking-tight">
                        <span className="text-cyan-400">Edu</span>Sphere
                    </span>
                </div>

                <span className="hidden sm:block text-xs font-semibold text-slate-500 uppercase tracking-wider bg-white/5 px-3 py-1 rounded-full mr-auto">
                    Admin Dashboard
                </span>

                {/* Right side */}
                <div className="flex items-center gap-3 ml-auto">
                    {/* Search */}
                    <div className="relative hidden md:block">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                        <input
                            type="text"
                            placeholder="Search…"
                            value={searchGlobal}
                            onChange={(e) => setSearchGlobal(e.target.value)}
                            className="pl-9 pr-4 py-1.5 w-48 bg-white/5 border border-white/10 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/30 focus:w-64 transition-all"
                        />
                    </div>
                    {/* Notifications */}
                    <button className="relative p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition">
                        <Bell size={18} />
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-cyan-400 rounded-full shadow-lg shadow-cyan-500/50" />
                    </button>
                    {/* Avatar */}
                    <div className="w-8 h-8 bg-gradient-to-br from-cyan-500/30 to-blue-600/30 rounded-full flex items-center justify-center border border-cyan-500/20 text-xs font-bold text-cyan-400 cursor-pointer hover:border-cyan-500/40 transition">
                        A
                    </div>
                </div>
            </nav>

            {/* ── SIDEBAR ── */}
            {/* Mobile overlay */}
            {sidebarOpen && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />}

            <aside className={`fixed top-16 left-0 z-30 h-[calc(100vh-4rem)] w-60 bg-[#0b1120]/95 backdrop-blur-xl border-r border-white/5 flex flex-col transform transition-transform duration-200 lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <div className="flex-1 py-4 px-3 space-y-1">
                    {SIDEBAR_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.key;
                        return (
                            <button
                                key={item.key}
                                onClick={() => handleTabChange(item.key)}
                                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${active
                                    ? 'bg-cyan-500/10 text-cyan-400 shadow-sm shadow-cyan-500/5 border border-cyan-500/15'
                                    : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                                    }`}
                            >
                                <Icon size={18} className={active ? 'text-cyan-400' : ''} />
                                {item.label}
                            </button>
                        );
                    })}
                </div>

                {/* Footer */}
                <div className="px-3 py-4 border-t border-white/5 space-y-1">
                    <button className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-slate-500 hover:text-white hover:bg-white/5 transition">
                        <Settings size={16} /> Settings
                    </button>
                    <button className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-slate-500 hover:text-red-400 hover:bg-red-500/5 transition">
                        <LogOut size={16} /> Logout
                    </button>
                </div>
            </aside>

            {/* ── MAIN CONTENT ── */}
            <main className="pt-16 lg:pl-60 min-h-screen relative z-10">
                <div className="p-5 lg:p-8">
                    {activeTab === 'requests' && <AuthorRequestsTab />}
                    {activeTab === 'curriculum' && <CurriculumTab />}
                    {activeTab === 'oldPapers' && <OldPapersTab />}
                    {activeTab === 'calendar' && <AcademicCalendarTab />}
                </div>
            </main>
        </div>
    );
}

export default AdminDashboard;
