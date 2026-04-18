"use client";

import React, {
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";
import ReactMarkdown from "react-markdown";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
    ArrowLeft,
    Bot,
    FileText,
    MessageSquare,
    Upload,
    Loader2,
    X,
    Trash2,
    AlertTriangle,
    CheckCircle2,
    Clock,
    RefreshCw,
    Send,
    Plus,
    Paperclip,
    ChevronDown,
    ChevronUp,
    FileImage,
    FileType2,
    Sparkles,
    BookOpen,
    MoreVertical,
    Pencil,
    Search,
    Eye,
    Download,
    Settings,
    Quote,
    Code2,
    Copy,
    CheckCheck,
    ThumbsUp,
    ThumbsDown,
    BarChart2,
    Activity,
    TrendingUp,
    History,
    RotateCcw,
    Tag,
    Info,
    Layers,
    FlaskConical,
    ChevronRight,
    Play,
    ListChecks,
    Trophy,
    Zap,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/services/api";
import { tokenStore } from "@/lib/token-store";
import { workspaceStore } from "@/lib/workspace-store";
import type {
    Project,
    KnowledgeDocument,
    ChatSession,
    ChatMessage,
    ChatSource,
    DebugData,
    DebugChunk,
    ContextualizedQuery,
    EvaluationSetListItem,
    EvaluationCase,
    EvaluationRun,
    EvaluationRunListItem,
    EvaluationCaseResult,
} from "@/types/project";

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatRelative(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return new Date(dateStr).toLocaleDateString();
}

function fileTypeIcon(ft: string) {
    if (["png", "jpg", "jpeg", "gif", "webp", "bmp"].includes(ft))
        return <FileImage size={15} className="text-purple-500" />;
    if (ft === "pdf") return <FileType2 size={15} className="text-red-500" />;
    return <FileText size={15} className="text-blue-500" />;
}

const ALLOWED_EXTS = ["pdf", "docx", "doc", "txt", "md", "png", "jpg", "jpeg", "gif", "webp"];
const MAX_SIZE_MB = 50;

// ── Status badge ──────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: KnowledgeDocument["status"] }) {
    const map: Record<KnowledgeDocument["status"], { label: string; cls: string }> = {
        pending:    { label: "Pending",    cls: "bg-slate-100 text-slate-500" },
        processing: { label: "Processing", cls: "bg-amber-50 text-amber-700" },
        ready:      { label: "Ready",      cls: "bg-green-50 text-green-700" },
        failed:     { label: "Failed",     cls: "bg-red-50 text-red-600" },
        cancelled:  { label: "Cancelled",  cls: "bg-slate-100 text-slate-400" },
    };
    const { label, cls } = map[status] ?? { label: status, cls: "bg-slate-100 text-slate-500" };

    return (
        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>
            {status === "processing" && <Loader2 size={10} className="animate-spin" />}
            {status === "ready" && <CheckCircle2 size={10} />}
            {status === "pending" && <Clock size={10} />}
            {status === "failed" && <AlertTriangle size={10} />}
            {status === "cancelled" && <X size={10} />}
            {label}
        </span>
    );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Document Preview Modal ────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

const PREVIEWABLE = ["pdf", "png", "jpg", "jpeg", "gif", "webp", "txt", "md"];
const IMAGE_TYPES = ["png", "jpg", "jpeg", "gif", "webp"];

function DocumentPreviewModal({
    doc,
    projectId,
    onClose,
}: {
    doc: KnowledgeDocument;
    projectId: number;
    onClose: () => void;
}) {
    const [state, setState] = useState<"loading" | "ready" | "error">("loading");
    const [blobUrl, setBlobUrl] = useState<string | null>(null);
    const [textContent, setTextContent] = useState<string | null>(null);
    const objectUrlRef = useRef<string | null>(null);

    const canPreview = PREVIEWABLE.includes(doc.file_type.toLowerCase());
    const isImage = IMAGE_TYPES.includes(doc.file_type.toLowerCase());
    const isPdf = doc.file_type.toLowerCase() === "pdf";
    const isText = ["txt", "md"].includes(doc.file_type.toLowerCase());

    useEffect(() => {
        if (!canPreview) {
            setState("ready");
            return;
        }

        let cancelled = false;

        (async () => {
            try {
                const res = await api.get(
                    `/api/projects/${projectId}/documents/${doc.id}/file/`,
                    { responseType: isText ? "text" : "blob" },
                );

                if (cancelled) return;

                if (isText) {
                    setTextContent(res.data as string);
                } else {
                    const contentType = res.headers["content-type"] ?? "application/octet-stream";
                    const blob = new Blob([res.data as BlobPart], { type: contentType });
                    const url = URL.createObjectURL(blob);
                    objectUrlRef.current = url;
                    setBlobUrl(url);
                }
                setState("ready");
            } catch {
                if (!cancelled) setState("error");
            }
        })();

        return () => {
            cancelled = true;
            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
                objectUrlRef.current = null;
            }
        };
    }, [doc.id, projectId, canPreview, isText]);

    // Download helper: re-uses the already-fetched blob if available
    const handleDownload = async () => {
        try {
            let url = blobUrl;
            if (!url) {
                const res = await api.get(
                    `/api/projects/${projectId}/documents/${doc.id}/file/`,
                    { responseType: "blob" },
                );
                const contentType = res.headers["content-type"] ?? "application/octet-stream";
                const blob = new Blob([res.data as BlobPart], { type: contentType });
                url = URL.createObjectURL(blob);
                setTimeout(() => URL.revokeObjectURL(url!), 10000);
            }
            const a = document.createElement("a");
            a.href = url;
            a.download = doc.original_name;
            a.click();
        } catch {
            toast.error("Download failed.");
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onClick={onClose}
        >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

            {/* Panel */}
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: 0.15 }}
                onClick={e => e.stopPropagation()}
                className="relative z-10 flex flex-col rounded-2xl bg-white shadow-2xl w-full max-w-4xl"
                style={{ maxHeight: "90vh" }}
            >
                {/* Header */}
                <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 shrink-0">
                    <div className="shrink-0">{fileTypeIcon(doc.file_type)}</div>
                    <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-semibold text-slate-800 truncate">
                            {doc.original_name}
                        </p>
                        <p className="text-[11px] text-slate-400 uppercase tracking-wide">
                            {doc.file_type} · {formatBytes(doc.file_size)}
                        </p>
                    </div>
                    <button
                        onClick={handleDownload}
                        title="Download"
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                    >
                        <Download size={16} />
                    </button>
                    <button
                        onClick={onClose}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                    >
                        <X size={16} />
                    </button>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-hidden relative min-h-0">
                    {state === "loading" && (
                        <div className="flex h-64 items-center justify-center gap-2 text-slate-400">
                            <Loader2 size={20} className="animate-spin" />
                            <span className="text-[13px]">Loading preview…</span>
                        </div>
                    )}

                    {state === "error" && (
                        <div className="flex h-64 flex-col items-center justify-center gap-3 text-slate-500">
                            <AlertTriangle size={28} className="text-red-400" />
                            <p className="text-[13px]">Failed to load file.</p>
                            <button
                                onClick={handleDownload}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-[13px] font-medium text-white hover:bg-slate-700 transition-colors"
                            >
                                <Download size={13} />
                                Download instead
                            </button>
                        </div>
                    )}

                    {state === "ready" && (
                        <>
                            {isPdf && blobUrl && (
                                <iframe
                                    src={blobUrl}
                                    title={doc.original_name}
                                    className="w-full h-full"
                                    style={{ minHeight: "70vh", border: "none" }}
                                />
                            )}

                            {isImage && blobUrl && (
                                <div className="flex items-center justify-center overflow-auto p-6" style={{ minHeight: "40vh" }}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={blobUrl}
                                        alt={doc.original_name}
                                        className="max-w-full max-h-[70vh] rounded-lg object-contain shadow"
                                    />
                                </div>
                            )}

                            {isText && textContent !== null && (
                                <div className="overflow-auto p-5" style={{ maxHeight: "70vh" }}>
                                    <pre className="text-[12px] leading-relaxed text-slate-700 whitespace-pre-wrap break-words font-mono">
                                        {textContent}
                                    </pre>
                                </div>
                            )}

                            {!canPreview && (
                                <div className="flex h-64 flex-col items-center justify-center gap-3 text-slate-500">
                                    <FileText size={36} className="text-slate-300" />
                                    <p className="text-[14px] font-medium text-slate-600">
                                        Preview not available for .{doc.file_type} files
                                    </p>
                                    <p className="text-[12px] text-slate-400">
                                        Download the file to view it in your application.
                                    </p>
                                    <button
                                        onClick={handleDownload}
                                        className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-[13px] font-medium text-white hover:bg-slate-700 transition-colors"
                                    >
                                        <Download size={13} />
                                        Download
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </motion.div>
        </div>
    );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Knowledge Base Tab ────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

function KnowledgeBaseTab({ project }: { project: Project }) {
    const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<{ name: string; progress: number }[]>([]);
    const [dragOver, setDragOver] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    const [cancellingId, setCancellingId] = useState<number | null>(null);
    const [previewDoc, setPreviewDoc] = useState<KnowledgeDocument | null>(null);
    const [wsConnected, setWsConnected] = useState(false);
    const uploadAbortRef = useRef<AbortController | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const wsRef = useRef<WebSocket | null>(null);

    const fetchDocs = useCallback(async () => {
        try {
            const res = await api.get(`/api/projects/${project.id}/documents/`);
            setDocs(res.data);
        } catch {
            /* silent on refresh */
        } finally {
            setLoading(false);
        }
    }, [project.id]);

    useEffect(() => {
        fetchDocs();
    }, [fetchDocs]);

    // ── WebSocket for real-time status updates ────────────────────────────────
    useEffect(() => {
        const token = tokenStore.get();
        if (!token) return;

        const backendWs = (process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000")
            .replace(/^http:\/\//, "ws://")
            .replace(/^https:\/\//, "wss://");

        const ws = new WebSocket(
            `${backendWs}/ws/projects/${project.id}/documents/?token=${encodeURIComponent(token)}`,
        );
        wsRef.current = ws;

        ws.onopen = () => {
            setWsConnected(true);
            // WS is live — stop any active poll
            if (pollRef.current) {
                clearInterval(pollRef.current);
                pollRef.current = null;
            }
        };

        ws.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data as string);
                if (data.type === "document_status") {
                    setDocs(prev =>
                        prev.map(doc =>
                            doc.id === data.doc_id
                                ? {
                                    ...doc,
                                    status: data.status,
                                    ...(data.chunk_count !== undefined && { chunk_count: data.chunk_count }),
                                    ...(data.error_message !== undefined && { error_message: data.error_message }),
                                }
                                : doc,
                        ),
                    );
                }
            } catch { /* ignore malformed frames */ }
        };

        ws.onerror = () => setWsConnected(false);
        ws.onclose = () => setWsConnected(false);

        return () => {
            ws.close();
            wsRef.current = null;
            setWsConnected(false);
        };
    }, [project.id]);

    // ── Polling fallback (used when WebSocket is not connected) ───────────────
    useEffect(() => {
        if (wsConnected) return; // WS is handling updates
        const needsPoll = docs.some(d => d.status === "pending" || d.status === "processing");
        if (needsPoll && !pollRef.current) {
            pollRef.current = setInterval(fetchDocs, 3000);
        }
        if (!needsPoll && pollRef.current) {
            clearInterval(pollRef.current);
            pollRef.current = null;
        }
        return () => {
            if (pollRef.current) {
                clearInterval(pollRef.current);
                pollRef.current = null;
            }
        };
    }, [docs, fetchDocs, wsConnected]);

    const upload = async (files: FileList | File[]) => {
        const arr = Array.from(files);

        // Validate all files first
        const valid: File[] = [];
        for (const file of arr) {
            const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
            if (!ALLOWED_EXTS.includes(ext)) {
                toast.error(`"${file.name}" — unsupported type (.${ext}).`);
                continue;
            }
            if (file.size > MAX_SIZE_MB * 1024 * 1024) {
                toast.error(`"${file.name}" exceeds the ${MAX_SIZE_MB} MB limit.`);
                continue;
            }
            valid.push(file);
        }
        if (valid.length === 0) return;

        const abort = new AbortController();
        uploadAbortRef.current = abort;

        // Initialise progress entries for all valid files
        setUploadProgress(valid.map(f => ({ name: f.name, progress: 0 })));
        setUploading(true);

        const results = await Promise.allSettled(
            valid.map((file, idx) => {
                const fd = new FormData();
                fd.append("file", file);
                return api.post(`/api/projects/${project.id}/documents/`, fd, {
                    headers: { "Content-Type": "multipart/form-data" },
                    signal: abort.signal,
                    onUploadProgress: (evt) => {
                        const pct = evt.total ? Math.round((evt.loaded / evt.total) * 100) : 0;
                        setUploadProgress(prev =>
                            prev.map((e, i) => i === idx ? { ...e, progress: pct } : e)
                        );
                    },
                });
            })
        );

        results.forEach((result, idx) => {
            const file = valid[idx];
            if (result.status === "fulfilled") {
                setDocs(prev => [result.value.data, ...prev]);
                toast.success(`"${file.name}" uploaded — processing started.`);
            } else {
                const err = result.reason as any;
                if (err?.name === "CanceledError" || err?.code === "ERR_CANCELED") {
                    toast.info(`Upload of "${file.name}" cancelled.`);
                } else {
                    const msg = err?.response?.data?.detail ?? "Upload failed.";
                    toast.error(`"${file.name}": ${msg}`);
                }
            }
        });

        setUploading(false);
        setUploadProgress([]);
        uploadAbortRef.current = null;
    };

    const abortUpload = () => {
        uploadAbortRef.current?.abort();
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files.length) upload(e.dataTransfer.files);
    };

    const deleteDoc = async (doc: KnowledgeDocument) => {
        setDeletingId(doc.id);
        try {
            await api.delete(`/api/projects/${project.id}/documents/${doc.id}/`);
            setDocs(prev => prev.filter(d => d.id !== doc.id));
            toast.success(`"${doc.original_name}" deleted.`);
        } catch {
            toast.error("Failed to delete document.");
        } finally {
            setDeletingId(null);
        }
    };

    const cancelDoc = async (doc: KnowledgeDocument) => {
        setCancellingId(doc.id);
        try {
            const res = await api.post(`/api/projects/${project.id}/documents/${doc.id}/cancel/`);
            setDocs(prev => prev.map(d => (d.id === doc.id ? res.data : d)));
            toast.success(`"${doc.original_name}" cancelled.`);
        } catch (err: any) {
            toast.error(err.response?.data?.detail ?? "Failed to cancel.");
        } finally {
            setCancellingId(null);
        }
    };

    const reprocess = async (doc: KnowledgeDocument) => {
        try {
            const res = await api.post(
                `/api/projects/${project.id}/documents/${doc.id}/reprocess/`,
            );
            setDocs(prev => prev.map(d => (d.id === doc.id ? res.data : d)));
            toast.success(`Reprocessing "${doc.original_name}"…`);
        } catch (err: any) {
            toast.error(err.response?.data?.detail ?? "Failed to reprocess.");
        }
    };

    const readyCount = docs.filter(d => d.status === "ready").length;

    return (
        <div className="flex flex-col gap-6 p-6 max-w-3xl mx-auto w-full">
            {/* Summary bar */}
            {docs.length > 0 && (
                <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
                    <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-50">
                            <CheckCircle2 size={15} className="text-green-600" />
                        </div>
                        <div>
                            <p className="text-[13px] font-semibold text-slate-800">
                                {readyCount} / {docs.length} ready
                            </p>
                            <p className="text-[11px] text-slate-400">in knowledge base</p>
                        </div>
                    </div>
                    <div className="ml-auto flex items-center gap-3">
                        {docs.some(d => d.status === "processing" || d.status === "pending") && (
                            <div className="flex items-center gap-1.5 text-[12px] text-amber-600">
                                <Loader2 size={12} className="animate-spin" />
                                Processing…
                            </div>
                        )}
                        <div
                            title={wsConnected ? "Live updates active" : "Using polling fallback"}
                            className={`flex items-center gap-1 text-[11px] font-medium ${wsConnected ? "text-green-600" : "text-slate-400"}`}
                        >
                            <span className={`inline-block h-1.5 w-1.5 rounded-full ${wsConnected ? "bg-green-500 animate-pulse" : "bg-slate-300"}`} />
                            {wsConnected ? "Live" : "Polling"}
                        </div>
                    </div>
                </div>
            )}

            {/* Upload zone */}
            <div
                onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-all duration-200 cursor-pointer ${
                    dragOver
                        ? "border-primary-400 bg-primary-50"
                        : "border-slate-200 bg-white hover:border-primary-300 hover:bg-primary-50/40"
                }`}
                onClick={() => fileRef.current?.click()}
            >
                <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept=".pdf,.docx,.doc,.txt,.md,.png,.jpg,.jpeg,.gif,.webp"
                    className="hidden"
                    onChange={e => e.target.files && upload(e.target.files)}
                />
                {uploading ? (
                    <div className="w-full max-w-xs" onClick={e => e.stopPropagation()}>
                        <p className="text-[14px] font-semibold text-primary-700 mb-3 text-center">
                            Uploading {uploadProgress.length} file{uploadProgress.length !== 1 ? "s" : ""}…
                        </p>
                        <div className="space-y-2">
                            {uploadProgress.map((entry, i) => (
                                <div key={i}>
                                    <div className="flex justify-between mb-0.5">
                                        <span className="text-[11px] text-slate-600 truncate max-w-[180px]">{entry.name}</span>
                                        <span className="text-[11px] text-slate-500 ml-2 shrink-0">{entry.progress}%</span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-primary-500 transition-all duration-200"
                                            style={{ width: `${entry.progress}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                        <button
                            onClick={abortUpload}
                            className="mt-4 mx-auto flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-600 hover:bg-red-50 hover:border-red-200 hover:text-red-600 transition-colors"
                        >
                            <X size={12} />
                            Cancel all
                        </button>
                    </div>
                ) : (
                    <>
                        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 border border-primary-100">
                            <Upload size={24} className="text-primary-500" />
                        </div>
                        <p className="text-[14px] font-semibold text-slate-800 mb-1">
                            {dragOver ? "Drop files here" : "Drag & drop files, or click to browse"}
                        </p>
                        <p className="text-[12px] text-slate-400">
                            PDF, DOCX, TXT, MD, PNG, JPG, GIF, WebP · Max {MAX_SIZE_MB} MB each
                        </p>
                    </>
                )}
            </div>

            {/* Documents list */}
            {loading ? (
                <div className="flex justify-center py-8">
                    <Loader2 size={20} className="animate-spin text-slate-400" />
                </div>
            ) : docs.length === 0 ? (
                <div className="rounded-xl border border-slate-100 bg-white p-8 text-center">
                    <BookOpen size={32} className="mx-auto mb-3 text-slate-300" />
                    <p className="text-[14px] font-medium text-slate-500">No documents yet</p>
                    <p className="text-[13px] text-slate-400 mt-1">
                        Upload documents to build the knowledge base for this chatbot.
                    </p>
                </div>
            ) : (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="border-b border-slate-100 px-4 py-3">
                        <p className="text-[12px] font-semibold text-slate-500 uppercase tracking-wide">
                            Documents ({docs.length})
                        </p>
                    </div>
                    <AnimatePresence>
                        {docs.map((doc, i) => (
                            <motion.div
                                key={doc.id}
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                className={`flex items-center gap-3 px-4 py-3 transition-opacity ${doc.status === "cancelled" ? "opacity-50" : ""} ${
                                    i < docs.length - 1 ? "border-b border-slate-100" : ""
                                }`}
                            >
                                <div className="shrink-0">{fileTypeIcon(doc.file_type)}</div>

                                <div className="flex-1 min-w-0">
                                    <p className="text-[13px] font-medium text-slate-800 truncate">
                                        {doc.original_name}
                                    </p>
                                    <div className="flex items-center gap-2 mt-0.5">
                                        <span className="text-[11px] text-slate-400">
                                            {formatBytes(doc.file_size)}
                                        </span>
                                        {doc.status === "ready" && (
                                            <>
                                                <span className="text-slate-200">·</span>
                                                <span className="text-[11px] text-slate-400">
                                                    {doc.chunk_count} chunks
                                                </span>
                                            </>
                                        )}
                                        <span className="text-slate-200">·</span>
                                        <span className="text-[11px] text-slate-400">
                                            {formatRelative(doc.created_at)}
                                        </span>
                                    </div>
                                    {doc.status === "failed" && doc.error_message && (
                                        <p className="mt-0.5 text-[11px] text-red-500 truncate">
                                            {doc.error_message}
                                        </p>
                                    )}
                                </div>

                                <StatusBadge status={doc.status} />

                                {/* Actions */}
                                <div className="shrink-0 flex items-center gap-1">
                                    {/* Preview / open */}
                                    <button
                                        onClick={() => setPreviewDoc(doc)}
                                        title="Preview file"
                                        className="rounded-lg p-1.5 text-slate-400 hover:bg-primary-50 hover:text-primary-600 transition-colors"
                                    >
                                        <Eye size={13} />
                                    </button>

                                    {(doc.status === "failed" || doc.status === "cancelled") && (
                                        <button
                                            onClick={() => reprocess(doc)}
                                            title="Retry processing"
                                            className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-600 transition-colors"
                                        >
                                            <RefreshCw size={13} />
                                        </button>
                                    )}
                                    {(doc.status === "pending" || doc.status === "processing") ? (
                                        <button
                                            onClick={() => cancelDoc(doc)}
                                            disabled={cancellingId === doc.id}
                                            title="Cancel processing"
                                            className="rounded-lg p-1.5 text-slate-400 hover:bg-orange-50 hover:text-orange-600 disabled:opacity-40 transition-colors"
                                        >
                                            {cancellingId === doc.id ? (
                                                <Loader2 size={13} className="animate-spin" />
                                            ) : (
                                                <X size={13} />
                                            )}
                                        </button>
                                    ) : (
                                        <button
                                            onClick={() => deleteDoc(doc)}
                                            disabled={deletingId === doc.id}
                                            title="Delete document"
                                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 transition-colors"
                                        >
                                            {deletingId === doc.id ? (
                                                <Loader2 size={13} className="animate-spin" />
                                            ) : (
                                                <Trash2 size={13} />
                                            )}
                                        </button>
                                    )}
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            )}

            {/* Preview modal */}
            <AnimatePresence>
                {previewDoc && (
                    <DocumentPreviewModal
                        key={previewDoc.id}
                        doc={previewDoc}
                        projectId={project.id}
                        onClose={() => setPreviewDoc(null)}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Embed Tab ────────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

function EmbedTab({ project }: { project: Project }) {
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";
    const scriptTag = `<script\n  src="${backendUrl}/widget.js"\n  data-chatbot-token="${project.public_token}"\n></script>`;

    const [copied, setCopied] = useState(false);

    function handleCopy() {
        navigator.clipboard.writeText(scriptTag).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        });
    }

    return (
        <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
            {/* Header */}
            <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-100">
                    <Code2 size={18} className="text-indigo-600" />
                </div>
                <div>
                    <h2 className="text-[15px] font-bold text-slate-900">Embed Chatbot</h2>
                    <p className="text-[12px] text-slate-400">Add this chatbot to any website in seconds</p>
                </div>
            </div>

            {/* How-to */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                <p className="text-[13px] font-semibold text-slate-700">How to embed</p>
                <ol className="space-y-2 text-[13px] text-slate-600 list-decimal list-inside">
                    <li>Copy the script tag below.</li>
                    <li>
                        Paste it just before the closing{" "}
                        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[12px] font-mono text-slate-700">
                            &lt;/body&gt;
                        </code>{" "}
                        tag of your HTML page — or in your Next.js / React root layout.
                    </li>
                    <li>That's it — a chat bubble will appear in the bottom-right corner.</li>
                </ol>
            </div>

            {/* Script snippet */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 bg-slate-50">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Embed snippet
                    </span>
                    <button
                        onClick={handleCopy}
                        className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-all border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                    >
                        {copied ? (
                            <>
                                <CheckCheck size={13} className="text-green-500" />
                                Copied!
                            </>
                        ) : (
                            <>
                                <Copy size={13} />
                                Copy
                            </>
                        )}
                    </button>
                </div>
                <pre className="p-4 text-[12.5px] leading-relaxed font-mono text-slate-700 bg-slate-950 text-green-300 overflow-x-auto whitespace-pre">
                    {scriptTag}
                </pre>
            </div>

            {/* Token info */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <p className="text-[13px] font-semibold text-slate-700">Chatbot token</p>
                <p className="text-[12px] text-slate-500">
                    This token identifies your chatbot. Keep it private — anyone with this token can
                    query your chatbot's knowledge base.
                </p>
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <code className="flex-1 text-[12px] font-mono text-slate-700 break-all">
                        {project.public_token}
                    </code>
                </div>
            </div>

            {/* Framework notes */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
                <p className="text-[13px] font-semibold text-slate-700">Framework notes</p>
                <div className="space-y-2 text-[12.5px] text-slate-500">
                    <p>
                        <span className="font-medium text-slate-700">Plain HTML —</span>{" "}
                        paste inside <code className="rounded bg-slate-100 px-1 font-mono">&lt;body&gt;</code>.
                    </p>
                    <p>
                        <span className="font-medium text-slate-700">Next.js —</span>{" "}
                        use{" "}
                        <code className="rounded bg-slate-100 px-1 font-mono">{"next/script"}</code>{" "}
                        with <code className="rounded bg-slate-100 px-1 font-mono">strategy="lazyOnload"</code>{" "}
                        in your root <code className="rounded bg-slate-100 px-1 font-mono">layout.tsx</code>.
                    </p>
                    <p>
                        <span className="font-medium text-slate-700">React —</span>{" "}
                        append the script in a <code className="rounded bg-slate-100 px-1 font-mono">useEffect</code>{" "}
                        in your root component, or use a library like{" "}
                        <code className="rounded bg-slate-100 px-1 font-mono">react-helmet</code>.
                    </p>
                    <p>
                        <span className="font-medium text-slate-700">Any other framework —</span>{" "}
                        the widget is a plain{" "}
                        <code className="rounded bg-slate-100 px-1 font-mono">&lt;script&gt;</code>{" "}
                        tag. Drop it anywhere in the page HTML.
                    </p>
                </div>
            </div>
        </div>
    );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Settings Tab ─────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

interface PromptVersion {
    id: number;
    prompt: string;
    label: string;
    created_by_name?: string;
    created_at: string;
}

function ToggleRow({
    icon: Icon,
    iconColor,
    iconBg,
    label,
    description,
    checked,
    onToggle,
    saving,
    infoNote,
}: {
    icon: React.ComponentType<{ size?: number; className?: string }>;
    iconColor: string;
    iconBg: string;
    label: string;
    description: string;
    checked: boolean;
    onToggle: () => void;
    saving: boolean;
    infoNote?: string;
}) {
    return (
        <div className="flex items-start gap-4 px-5 py-4">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border mt-0.5 ${iconBg}`}>
                <Icon size={15} className={iconColor} />
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-slate-800">{label}</p>
                <p className="text-[13px] text-slate-500 mt-0.5 leading-relaxed">{description}</p>
                {infoNote && (
                    <p className="flex items-center gap-1 text-[11px] text-amber-600 mt-1">
                        <Info size={10} />
                        {infoNote}
                    </p>
                )}
            </div>
            <button
                onClick={onToggle}
                disabled={saving}
                aria-checked={checked}
                role="switch"
                className={`relative mt-0.5 shrink-0 h-6 w-11 rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 disabled:opacity-60 ${
                    checked ? "bg-primary-600" : "bg-slate-300"
                }`}
            >
                <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${checked ? "translate-x-5" : "translate-x-0"}`} />
                {saving && <Loader2 size={10} className="absolute inset-0 m-auto animate-spin text-white" />}
            </button>
        </div>
    );
}

function SettingsTab({
    project,
    onUpdate,
    onDelete,
}: {
    project: Project;
    onUpdate: (updated: Project) => void;
    onDelete: () => void;
}) {
    const inputCls = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-200 transition";
    const labelCls = "block text-[12px] font-semibold text-slate-600 mb-1";

    // ── General + chat config form ─────────────────────────────────────────────
    const [form, setForm] = useState({
        name: project.name,
        description: project.description,
        model: project.model as Project["model"],
        temperature: String(project.temperature),
        similarity_top_k: String(project.similarity_top_k),
        chunking_strategy: project.chunking_strategy as Project["chunking_strategy"],
    });
    const [savingGeneral, setSavingGeneral] = useState(false);

    // ── System prompt ─────────────────────────────────────────────────────────
    const [systemPrompt, setSystemPrompt] = useState(project.system_prompt);
    const [savingPrompt, setSavingPrompt] = useState(false);

    // ── Per-toggle saving state ───────────────────────────────────────────────
    const [savingCitations, setSavingCitations] = useState(false);
    const [savingHybrid, setSavingHybrid] = useState(false);
    const [savingReranker, setSavingReranker] = useState(false);
    const [savingHyde, setSavingHyde] = useState(false);
    const [savingMultiQuery, setSavingMultiQuery] = useState(false);

    // ── Prompt versioning ─────────────────────────────────────────────────────
    const [versions, setVersions] = useState<PromptVersion[]>([]);
    const [loadingVersions, setLoadingVersions] = useState(true);
    const [savingVersion, setSavingVersion] = useState(false);
    const [versionLabel, setVersionLabel] = useState("");
    const [showSaveVersion, setShowSaveVersion] = useState(false);

    // ── Danger zone ───────────────────────────────────────────────────────────
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deletingProject, setDeletingProject] = useState(false);

    // Sync form when project prop changes (e.g. after restore or toggle)
    useEffect(() => {
        setForm({
            name: project.name,
            description: project.description,
            model: project.model,
            temperature: String(project.temperature),
            similarity_top_k: String(project.similarity_top_k),
            chunking_strategy: project.chunking_strategy,
        });
        setSystemPrompt(project.system_prompt);
    }, [project]);

    useEffect(() => {
        api.get(`/api/projects/${project.id}/prompt-versions/`)
            .then(res => setVersions(res.data))
            .catch(() => {})
            .finally(() => setLoadingVersions(false));
    }, [project.id]);

    // ── Helpers ───────────────────────────────────────────────────────────────

    const patchProject = async (
        payload: Record<string, unknown>,
        setSaving: (v: boolean) => void,
        successMsg: string,
    ) => {
        setSaving(true);
        try {
            const res = await api.patch(`/api/projects/${project.id}/`, payload);
            onUpdate(res.data as Project);
            toast.success(successMsg);
        } catch {
            toast.error("Failed to save changes.");
        } finally {
            setSaving(false);
        }
    };

    const saveGeneral = async () => {
        const temp = parseFloat(form.temperature);
        const topK = parseInt(form.similarity_top_k, 10);
        if (!form.name.trim()) { toast.error("Project name cannot be blank."); return; }
        if (isNaN(temp) || temp < 0 || temp > 2) { toast.error("Temperature must be between 0 and 2."); return; }
        if (isNaN(topK) || topK < 1 || topK > 20) { toast.error("Top-K must be between 1 and 20."); return; }
        await patchProject(
            { name: form.name.trim(), description: form.description, model: form.model, temperature: temp, similarity_top_k: topK, chunking_strategy: form.chunking_strategy },
            setSavingGeneral,
            "Settings saved.",
        );
    };

    const savePrompt = async () => {
        if (!systemPrompt.trim()) { toast.error("System prompt cannot be blank."); return; }
        await patchProject({ system_prompt: systemPrompt }, setSavingPrompt, "System prompt saved.");
    };

    const saveVersion = async () => {
        setSavingVersion(true);
        try {
            const res = await api.post(`/api/projects/${project.id}/prompt-versions/`, {
                prompt: project.system_prompt,
                label: versionLabel.trim() || undefined,
            });
            setVersions(prev => [res.data, ...prev]);
            setVersionLabel("");
            setShowSaveVersion(false);
            toast.success("Prompt version saved.");
        } catch {
            toast.error("Failed to save version.");
        } finally {
            setSavingVersion(false);
        }
    };

    const restoreVersion = async (version: PromptVersion) => {
        try {
            const res = await api.patch(`/api/projects/${project.id}/`, { system_prompt: version.prompt });
            onUpdate(res.data as Project);
            toast.success("Prompt restored.");
        } catch {
            toast.error("Failed to restore prompt.");
        }
    };

    const deleteVersion = async (versionId: number) => {
        try {
            await api.delete(`/api/projects/${project.id}/prompt-versions/${versionId}/`);
            setVersions(prev => prev.filter(v => v.id !== versionId));
            toast.success("Version deleted.");
        } catch {
            toast.error("Failed to delete version.");
        }
    };

    const handleDeleteProject = async () => {
        setDeletingProject(true);
        try {
            await api.delete(`/api/projects/${project.id}/`);
            toast.success("Project deleted.");
            onDelete();
        } catch {
            toast.error("Failed to delete project.");
            setDeletingProject(false);
        }
    };

    return (
        <div className="p-6 max-w-2xl mx-auto w-full space-y-6">
            <div>
                <h2 className="font-heading text-[16px] font-bold text-slate-800 mb-1">Project Settings</h2>
                <p className="text-[13px] text-slate-500">Configure your project, chatbot behaviour, and retrieval quality.</p>
            </div>

            {/* ── General ──────────────────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-100 bg-slate-50">
                    <Layers size={14} className="text-slate-400" />
                    <span className="text-[13px] font-semibold text-slate-700">General</span>
                </div>
                <div className="p-5 space-y-4">
                    <div>
                        <label className={labelCls}>Project name</label>
                        <input
                            value={form.name}
                            onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                            className={inputCls}
                            placeholder="My Chatbot"
                            maxLength={255}
                        />
                    </div>
                    <div>
                        <label className={labelCls}>Description</label>
                        <input
                            value={form.description}
                            onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                            className={inputCls}
                            placeholder="Optional description"
                            maxLength={500}
                        />
                    </div>
                    <div>
                        <label className={labelCls}>LLM model</label>
                        <select
                            value={form.model}
                            onChange={e => setForm(f => ({ ...f, model: e.target.value as Project["model"] }))}
                            className={inputCls}
                        >
                            <option value="gpt-4o-mini">GPT-4o Mini — fast &amp; affordable</option>
                            <option value="gpt-4o">GPT-4o — most capable</option>
                            <option value="gpt-4-turbo">GPT-4 Turbo</option>
                        </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className={labelCls}>
                                Temperature
                                <span className="ml-1 font-normal text-slate-400">(0 – 2)</span>
                            </label>
                            <input
                                type="number"
                                value={form.temperature}
                                onChange={e => setForm(f => ({ ...f, temperature: e.target.value }))}
                                min={0} max={2} step={0.05}
                                className={inputCls}
                            />
                        </div>
                        <div>
                            <label className={labelCls}>
                                Top-K chunks
                                <span className="ml-1 font-normal text-slate-400">(1 – 20)</span>
                            </label>
                            <input
                                type="number"
                                value={form.similarity_top_k}
                                onChange={e => setForm(f => ({ ...f, similarity_top_k: e.target.value }))}
                                min={1} max={20} step={1}
                                className={inputCls}
                            />
                        </div>
                    </div>
                    <div>
                        <label className={labelCls}>
                            Chunking strategy
                            <span className="ml-1 font-normal text-slate-400">— applies on next reprocess</span>
                        </label>
                        <select
                            value={form.chunking_strategy}
                            onChange={e => setForm(f => ({ ...f, chunking_strategy: e.target.value as Project["chunking_strategy"] }))}
                            className={inputCls}
                        >
                            <option value="sentence">Sentence Splitter (default)</option>
                            <option value="recursive">Recursive Character Splitting</option>
                            <option value="sentence_window">Sentence Window</option>
                            <option value="parent_document">Parent Document</option>
                        </select>
                    </div>
                    <div className="flex justify-end">
                        <button
                            onClick={saveGeneral}
                            disabled={savingGeneral}
                            className="flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-primary-500 disabled:opacity-60 transition-colors"
                        >
                            {savingGeneral ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                            Save changes
                        </button>
                    </div>
                </div>
            </div>

            {/* ── System Prompt ─────────────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50">
                    <div className="flex items-center gap-2">
                        <BookOpen size={14} className="text-slate-400" />
                        <span className="text-[13px] font-semibold text-slate-700">System Prompt</span>
                    </div>
                    <button
                        onClick={() => setShowSaveVersion(v => !v)}
                        className="flex items-center gap-1.5 text-[12px] font-medium text-primary-600 hover:text-primary-700 transition-colors"
                    >
                        <Tag size={12} />
                        Save as version
                    </button>
                </div>

                <AnimatePresence>
                    {showSaveVersion && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                        >
                            <div className="flex gap-2 p-3 bg-primary-50 border-b border-primary-100">
                                <input
                                    value={versionLabel}
                                    onChange={e => setVersionLabel(e.target.value)}
                                    placeholder="Optional label (e.g. 'v2 – added tone guidelines')"
                                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 outline-none focus:border-primary-400"
                                />
                                <button
                                    onClick={saveVersion}
                                    disabled={savingVersion}
                                    className="flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-primary-500 disabled:opacity-60 transition-colors"
                                >
                                    {savingVersion ? <Loader2 size={13} className="animate-spin" /> : <Tag size={13} />}
                                    Save
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                <div className="p-5 space-y-3">
                    <textarea
                        value={systemPrompt}
                        onChange={e => setSystemPrompt(e.target.value)}
                        rows={7}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-slate-800 placeholder:text-slate-400 outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-200 resize-y transition font-mono leading-relaxed"
                        placeholder="You are a helpful assistant…"
                    />
                    <div className="flex justify-end">
                        <button
                            onClick={savePrompt}
                            disabled={savingPrompt}
                            className="flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-primary-500 disabled:opacity-60 transition-colors"
                        >
                            {savingPrompt ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                            Save prompt
                        </button>
                    </div>
                </div>

                {(loadingVersions || versions.length > 0) && (
                    <>
                        <div className="border-t border-slate-100 px-5 py-3 bg-slate-50">
                            <div className="flex items-center gap-2">
                                <History size={13} className="text-slate-400" />
                                <span className="text-[12px] font-semibold text-slate-500 uppercase tracking-wide">Saved versions</span>
                            </div>
                        </div>
                        <div className="divide-y divide-slate-100">
                            {loadingVersions ? (
                                <div className="flex justify-center py-4">
                                    <Loader2 size={16} className="animate-spin text-slate-300" />
                                </div>
                            ) : (
                                versions.map(v => (
                                    <div key={v.id} className="flex items-center gap-3 px-5 py-3">
                                        <div className="flex-1 min-w-0">
                                            <p className="text-[13px] font-medium text-slate-800 truncate">
                                                {v.label || <span className="text-slate-400 italic">Untitled</span>}
                                            </p>
                                            <p className="text-[11px] text-slate-400 mt-0.5">
                                                {formatRelative(v.created_at)} · {v.prompt.length} chars
                                            </p>
                                        </div>
                                        <button
                                            onClick={() => restoreVersion(v)}
                                            title="Restore this version"
                                            className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-slate-600 border border-slate-200 hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700 transition-colors"
                                        >
                                            <RotateCcw size={11} />
                                            Restore
                                        </button>
                                        <button
                                            onClick={() => deleteVersion(v.id)}
                                            title="Delete version"
                                            className="rounded-lg p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </>
                )}
            </div>

            {/* ── RAG Quality ───────────────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-100 bg-slate-50">
                    <Sparkles size={14} className="text-slate-400" />
                    <span className="text-[13px] font-semibold text-slate-700">RAG Quality</span>
                </div>
                <div className="divide-y divide-slate-100">
                    <ToggleRow
                        icon={Search}
                        iconBg="bg-blue-50 border-blue-100"
                        iconColor="text-blue-600"
                        label="Hybrid search"
                        description="Combines dense vector similarity with BM25 keyword search, merged via Reciprocal Rank Fusion. Improves recall for exact-match queries."
                        checked={project.hybrid_search_enabled}
                        saving={savingHybrid}
                        onToggle={() => patchProject(
                            { hybrid_search_enabled: !project.hybrid_search_enabled },
                            setSavingHybrid,
                            project.hybrid_search_enabled ? "Hybrid search disabled." : "Hybrid search enabled.",
                        )}
                    />
                    <ToggleRow
                        icon={Layers}
                        iconBg="bg-violet-50 border-violet-100"
                        iconColor="text-violet-600"
                        label="Re-ranking"
                        description="Re-scores retrieved chunks with a cross-encoder (BAAI/bge-reranker-base) before passing to the LLM. Significantly improves precision at the cost of a small latency increase."
                        checked={project.reranker_enabled}
                        saving={savingReranker}
                        infoNote="Model loads in background on first enable — may add 1–2 s to the first query."
                        onToggle={() => patchProject(
                            { reranker_enabled: !project.reranker_enabled },
                            setSavingReranker,
                            project.reranker_enabled ? "Re-ranking disabled." : "Re-ranking enabled.",
                        )}
                    />
                    <ToggleRow
                        icon={Sparkles}
                        iconBg="bg-amber-50 border-amber-100"
                        iconColor="text-amber-600"
                        label="HyDE"
                        description="Hypothetical Document Embeddings: generates a synthetic answer to the query and searches using that answer's embedding. Improves recall for vague or abstract questions."
                        checked={project.use_hyde}
                        saving={savingHyde}
                        onToggle={() => patchProject(
                            { use_hyde: !project.use_hyde },
                            setSavingHyde,
                            project.use_hyde ? "HyDE disabled." : "HyDE enabled.",
                        )}
                    />
                    <ToggleRow
                        icon={BookOpen}
                        iconBg="bg-green-50 border-green-100"
                        iconColor="text-green-600"
                        label="Multi-query"
                        description="Generates 3–5 query paraphrases, retrieves chunks for each, then deduplicates before ranking. Best combined with re-ranking for maximum precision."
                        checked={project.use_multi_query}
                        saving={savingMultiQuery}
                        onToggle={() => patchProject(
                            { use_multi_query: !project.use_multi_query },
                            setSavingMultiQuery,
                            project.use_multi_query ? "Multi-query disabled." : "Multi-query enabled.",
                        )}
                    />
                </div>
            </div>

            {/* ── Citations ─────────────────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <ToggleRow
                    icon={Quote}
                    iconBg="bg-primary-50 border-primary-100"
                    iconColor="text-primary-600"
                    label="Show citations"
                    description="When enabled, the chatbot lists the source documents it referenced to answer each question. Turn off for a cleaner, citation-free conversation style."
                    checked={project.show_citations}
                    saving={savingCitations}
                    onToggle={() => patchProject(
                        { show_citations: !project.show_citations },
                        setSavingCitations,
                        project.show_citations ? "Citations disabled." : "Citations enabled.",
                    )}
                />
            </div>

            {/* ── Danger Zone ───────────────────────────────────────────────── */}
            <div className="rounded-xl border border-red-200 bg-white overflow-hidden">
                <div className="flex items-center gap-2 px-5 py-3.5 border-b border-red-100 bg-red-50">
                    <AlertTriangle size={14} className="text-red-400" />
                    <span className="text-[13px] font-semibold text-red-700">Danger Zone</span>
                </div>
                <div className="px-5 py-4 flex items-start justify-between gap-4">
                    <div>
                        <p className="text-[13px] font-semibold text-slate-800">Delete this project</p>
                        <p className="text-[12px] text-slate-500 mt-0.5">
                            Permanently deletes the project, all documents, and the vector index. This cannot be undone.
                        </p>
                    </div>
                    {confirmDelete ? (
                        <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[12px] text-red-600 font-medium">Sure?</span>
                            <button
                                onClick={handleDeleteProject}
                                disabled={deletingProject}
                                className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-red-500 disabled:opacity-60 transition-colors"
                            >
                                {deletingProject ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                                Delete
                            </button>
                            <button
                                onClick={() => setConfirmDelete(false)}
                                className="rounded-lg px-3 py-1.5 text-[12px] font-medium text-slate-500 border border-slate-200 hover:bg-slate-50 transition-colors"
                            >
                                Cancel
                            </button>
                        </div>
                    ) : (
                        <button
                            onClick={() => setConfirmDelete(true)}
                            className="shrink-0 rounded-lg border border-red-200 px-3 py-1.5 text-[12px] font-medium text-red-600 hover:bg-red-50 transition-colors"
                        >
                            Delete project
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Analytics Tab ────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

interface AnalyticsData {
    total_queries_30d: number;
    context_quality: { high: number; low: number; none: number };
    failed_queries: Array<{ query: string; created_at: string }>;
    daily_queries: Array<{ date: string; count: number }>;
    avg_response_time_ms: number | null;
    total_sessions: number;
    total_messages: number;
    total_input_tokens: number | null;
    total_output_tokens: number | null;
    avg_tokens_per_query: number | null;
    top_queries: Array<{ query: string; count: number }>;
    feedback_stats: { up: number; down: number };
}

function AnalyticsTab({ project }: { project: Project }) {
    const [data, setData] = useState<AnalyticsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        api.get(`/api/projects/${project.id}/analytics/`)
            .then(res => setData(res.data))
            .catch(() => setError(true))
            .finally(() => setLoading(false));
    }, [project.id]);

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <Loader2 size={20} className="animate-spin text-slate-300" />
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-slate-400">
                <AlertTriangle size={24} className="text-red-300" />
                <p className="text-[13px]">Failed to load analytics.</p>
            </div>
        );
    }

    const total = data.context_quality.high + data.context_quality.low + data.context_quality.none;
    const highPct = total > 0 ? Math.round((data.context_quality.high / total) * 100) : 0;
    const lowPct  = total > 0 ? Math.round((data.context_quality.low  / total) * 100) : 0;
    const nonePct = total > 0 ? Math.round((data.context_quality.none / total) * 100) : 0;
    const maxDay  = Math.max(...data.daily_queries.map(d => d.count), 1);

    return (
        <div className="p-6 max-w-3xl mx-auto w-full space-y-6">
            <div>
                <h2 className="font-heading text-[16px] font-bold text-slate-800 mb-1">Analytics</h2>
                <p className="text-[13px] text-slate-500">Last 30 days — usage and retrieval quality overview.</p>
            </div>

            {/* ── Stats grid ──────────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {([
                    { label: "Queries (30d)", value: data.total_queries_30d, icon: MessageSquare, color: "text-primary-600", bg: "bg-primary-50 border-primary-100" },
                    { label: "Avg response",  value: data.avg_response_time_ms != null ? `${data.avg_response_time_ms}ms` : "—", icon: Activity, color: "text-green-600", bg: "bg-green-50 border-green-100" },
                    { label: "Sessions",      value: data.total_sessions,    icon: Sparkles,     color: "text-violet-600", bg: "bg-violet-50 border-violet-100" },
                    { label: "Messages",      value: data.total_messages,    icon: BookOpen,     color: "text-amber-600",  bg: "bg-amber-50 border-amber-100" },
                ] as const).map(({ label, value, icon: Icon, color, bg }) => (
                    <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 flex items-start gap-3">
                        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${bg}`}>
                            <Icon size={14} className={color} />
                        </div>
                        <div>
                            <p className="text-[18px] font-bold text-slate-900 leading-none">{value}</p>
                            <p className="text-[11px] text-slate-400 mt-1">{label}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* ── Context quality ─────────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-2 mb-4">
                    <TrendingUp size={14} className="text-slate-400" />
                    <p className="text-[13px] font-semibold text-slate-700">Context quality breakdown</p>
                    <span className="text-[11px] text-slate-400">(30d)</span>
                </div>
                {total === 0 ? (
                    <p className="text-[13px] text-slate-400 text-center py-4">No queries yet — start chatting to see data here.</p>
                ) : (
                    <div className="space-y-3">
                        {([
                            { label: "High quality", pct: highPct, count: data.context_quality.high, barCls: "bg-green-500" },
                            { label: "Low quality",  pct: lowPct,  count: data.context_quality.low,  barCls: "bg-amber-400" },
                            { label: "No context",   pct: nonePct, count: data.context_quality.none, barCls: "bg-red-400" },
                        ] as const).map(({ label, pct, count, barCls }) => (
                            <div key={label}>
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[12px] text-slate-600">{label}</span>
                                    <span className="text-[12px] font-medium text-slate-700">
                                        {pct}% <span className="font-normal text-slate-400">({count})</span>
                                    </span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                                    <div className={`h-full rounded-full ${barCls} transition-all duration-500`} style={{ width: `${pct}%` }} />
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* ── Daily queries ────────────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-2 mb-4">
                    <BarChart2 size={14} className="text-slate-400" />
                    <p className="text-[13px] font-semibold text-slate-700">Queries per day</p>
                    <span className="text-[11px] text-slate-400">(last 7 days)</span>
                </div>
                {data.daily_queries.length === 0 ? (
                    <p className="text-[13px] text-slate-400 text-center py-4">No data for this period.</p>
                ) : (
                    <div className="flex items-end gap-2" style={{ height: "88px" }}>
                        {data.daily_queries.map(d => {
                            const heightPct = Math.max(Math.round((d.count / maxDay) * 100), 4);
                            const dayLabel = new Date(d.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" });
                            return (
                                <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
                                    <span className="text-[10px] text-slate-400">{d.count > 0 ? d.count : ""}</span>
                                    <div className="w-full flex flex-col justify-end" style={{ height: "60px" }}>
                                        <div
                                            className="w-full rounded-t bg-primary-500 transition-all duration-500"
                                            style={{ height: `${heightPct}%` }}
                                            title={`${d.count} queries on ${d.date}`}
                                        />
                                    </div>
                                    <span className="text-[10px] text-slate-400">{dayLabel}</span>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ── Token usage ──────────────────────────────────────────────── */}
            {(data.total_input_tokens != null || data.total_output_tokens != null) && (
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center gap-2 mb-4">
                        <Zap size={14} className="text-slate-400" />
                        <p className="text-[13px] font-semibold text-slate-700">Token usage</p>
                        <span className="text-[11px] text-slate-400">(all time)</span>
                    </div>
                    <div className="grid grid-cols-3 gap-4">
                        {[
                            { label: "Input tokens", value: data.total_input_tokens?.toLocaleString() ?? "—", color: "text-blue-600", bg: "bg-blue-50 border-blue-100" },
                            { label: "Output tokens", value: data.total_output_tokens?.toLocaleString() ?? "—", color: "text-violet-600", bg: "bg-violet-50 border-violet-100" },
                            { label: "Avg per query", value: data.avg_tokens_per_query != null ? Math.round(data.avg_tokens_per_query).toLocaleString() : "—", color: "text-amber-600", bg: "bg-amber-50 border-amber-100" },
                        ].map(({ label, value, color, bg }) => (
                            <div key={label} className="text-center">
                                <p className={`text-[20px] font-bold ${color}`}>{value}</p>
                                <p className="text-[11px] text-slate-400 mt-1">{label}</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* ── Feedback breakdown ───────────────────────────────────────── */}
            {(data.feedback_stats.up > 0 || data.feedback_stats.down > 0) && (() => {
                const total = data.feedback_stats.up + data.feedback_stats.down;
                const upPct = total > 0 ? Math.round((data.feedback_stats.up / total) * 100) : 0;
                return (
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                        <div className="flex items-center gap-2 mb-4">
                            <ThumbsUp size={14} className="text-slate-400" />
                            <p className="text-[13px] font-semibold text-slate-700">Response feedback</p>
                            <span className="text-[11px] text-slate-400">(all time)</span>
                        </div>
                        <div className="flex items-center gap-6">
                            <div className="flex items-center gap-2">
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-50 border border-green-100">
                                    <ThumbsUp size={14} className="text-green-600" />
                                </div>
                                <div>
                                    <p className="text-[16px] font-bold text-slate-900">{data.feedback_stats.up}</p>
                                    <p className="text-[11px] text-slate-400">positive</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 border border-red-100">
                                    <ThumbsDown size={14} className="text-red-500" />
                                </div>
                                <div>
                                    <p className="text-[16px] font-bold text-slate-900">{data.feedback_stats.down}</p>
                                    <p className="text-[11px] text-slate-400">negative</p>
                                </div>
                            </div>
                            <div className="flex-1">
                                <div className="flex items-center justify-between mb-1">
                                    <span className="text-[12px] text-slate-500">Satisfaction</span>
                                    <span className="text-[12px] font-semibold text-slate-700">{upPct}%</span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                                    <div
                                        className="h-full rounded-full bg-green-500 transition-all duration-500"
                                        style={{ width: `${upPct}%` }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* ── Top queries ──────────────────────────────────────────────── */}
            {data.top_queries.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-100">
                        <TrendingUp size={13} className="text-slate-400" />
                        <span className="text-[13px] font-semibold text-slate-700">Top queries</span>
                        <span className="text-[11px] text-slate-400">(last 30 days)</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {data.top_queries.map((q, i) => {
                            const maxCount = data.top_queries[0]?.count ?? 1;
                            const barPct = Math.round((q.count / maxCount) * 100);
                            return (
                                <div key={i} className="flex items-center gap-3 px-5 py-3 group">
                                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-500">
                                        {i + 1}
                                    </span>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-[13px] text-slate-700 truncate">{q.query}</p>
                                        <div className="mt-1 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-primary-400 transition-all duration-500"
                                                style={{ width: `${barPct}%` }}
                                            />
                                        </div>
                                    </div>
                                    <span className="shrink-0 text-[12px] font-semibold text-slate-500 tabular-nums">
                                        ×{q.count}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ── Failed / no-context queries ─────────────────────────────── */}
            {data.failed_queries.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="flex items-center gap-2 px-5 py-3.5 border-b border-slate-100 bg-red-50">
                        <AlertTriangle size={13} className="text-red-400" />
                        <span className="text-[13px] font-semibold text-red-700">Unanswered queries</span>
                        <span className="text-[11px] text-slate-400">(no context retrieved — last 30d)</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {data.failed_queries.map((q, i) => (
                            <div key={i} className="flex items-start gap-3 px-5 py-3">
                                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-red-50 text-[10px] font-bold text-red-400">
                                    {i + 1}
                                </span>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[13px] text-slate-700 leading-relaxed">{q.query}</p>
                                    <p className="text-[11px] text-slate-400 mt-0.5">{formatRelative(q.created_at)}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Chat Tab ──────────────────────────────────────════════════════════════════
// ══════════════════════════════════════════════════════════════════════════════

// ── RAG Inspector ─────────────────────────────────────────────────────────────

function DebugChunkRow({ chunk, rank, highlight = false }: { chunk: DebugChunk; rank: number; highlight?: boolean }) {
    const [expanded, setExpanded] = useState(false);

    // Score bar width — clamp to 0–100%
    const scoreWidth = Math.round(Math.min(100, Math.max(0, (chunk.score ?? 0) * 100)));
    const scoreColor = scoreWidth >= 70 ? "bg-emerald-500" : scoreWidth >= 40 ? "bg-amber-400" : "bg-slate-300";

    return (
        <div className={`border rounded-lg overflow-hidden ${highlight ? "border-emerald-200 shadow-sm" : "border-slate-200"}`}>
            <button
                onClick={() => setExpanded(v => !v)}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left transition-colors ${highlight ? "bg-emerald-50 hover:bg-emerald-100/60" : "bg-white hover:bg-slate-50"}`}
            >
                <span className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 ${
                    highlight ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-500"
                }`}>
                    {rank}
                </span>
                <span className="flex-1 min-w-0 text-[11px] font-medium text-slate-700 truncate">
                    {chunk.doc_name}
                </span>
                {/* Score bar */}
                <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-14 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${scoreColor}`} style={{ width: `${scoreWidth}%` }} />
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 w-9 text-right">{(chunk.score ?? 0).toFixed(3)}</span>
                </div>
                {expanded ? <ChevronUp size={11} className="text-slate-400 shrink-0" /> : <ChevronDown size={11} className="text-slate-400 shrink-0" />}
            </button>
            <AnimatePresence>
                {expanded && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <div className={`px-3 pb-3 border-t ${highlight ? "bg-emerald-50/50 border-emerald-100" : "bg-slate-50 border-slate-100"}`}>
                            <p className="text-[11px] text-slate-600 leading-relaxed pt-2 whitespace-pre-wrap line-clamp-8">
                                {chunk.text}
                            </p>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

// ── RAG Pipeline Step ──────────────────────────────────────────────────────────

function PipelineStep({
    number,
    label,
    sublabel,
    active,
    onClick,
    color = "indigo",
}: {
    number: string;
    label: string;
    sublabel?: string;
    active: boolean;
    onClick: () => void;
    color?: "indigo" | "violet" | "blue" | "emerald";
}) {
    const colors = {
        indigo:  { ring: "border-indigo-400 bg-indigo-500",  text: "text-indigo-700",  bg: "bg-indigo-50 border-indigo-200",  dot: "bg-indigo-500" },
        violet:  { ring: "border-violet-400 bg-violet-500",  text: "text-violet-700",  bg: "bg-violet-50 border-violet-200",  dot: "bg-violet-500" },
        blue:    { ring: "border-blue-400 bg-blue-500",      text: "text-blue-700",    bg: "bg-blue-50 border-blue-200",      dot: "bg-blue-500" },
        emerald: { ring: "border-emerald-400 bg-emerald-500",text: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200",dot: "bg-emerald-500" },
    };
    const c = colors[color];

    return (
        <button
            onClick={onClick}
            className={`flex flex-col items-center gap-1 px-2 py-2 rounded-lg transition-all text-center min-w-[72px] border ${
                active ? `${c.bg} ${c.text}` : "border-transparent text-slate-400 hover:text-slate-600 hover:bg-slate-50"
            }`}
        >
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${active ? c.ring.split(" ")[1] : "bg-slate-300"}`}>
                {number}
            </span>
            <span className={`text-[10px] font-semibold leading-tight ${active ? c.text : "text-slate-500"}`}>{label}</span>
            {sublabel && <span className={`text-[9px] leading-tight ${active ? c.text + "/70" : "text-slate-400"}`}>{sublabel}</span>}
        </button>
    );
}

function RAGInspector({ debugData, messageId, projectId, sessionId }: {
    debugData: DebugData;
    messageId?: number;
    projectId: number;
    sessionId: number;
}) {
    const hasContextualized = !!debugData.contextualized_query;
    const hasVariants = (debugData.query_variants?.length ?? 0) > 0;
    const hasRetrieved = (debugData.retrieved_chunks?.length ?? 0) > 0;
    const hasReranked = (debugData.reranked_chunks?.length ?? 0) > 0;
    const hasAny = hasContextualized || hasVariants || hasRetrieved || hasReranked;

    type Section = 'contextualized' | 'variants' | 'retrieved' | 'reranked';
    const defaultSection: Section = hasReranked ? 'reranked' : hasRetrieved ? 'retrieved' : hasVariants ? 'variants' : 'contextualized';
    const [open, setOpen] = useState(false);
    const [activeSection, setActiveSection] = useState<Section>(defaultSection);

    type PipelineColor = "indigo" | "violet" | "blue" | "emerald";
    const allSteps: Array<{ id: Section; label: string; sublabel: string; color: PipelineColor; show: boolean }> = [
        { id: 'contextualized', label: 'Rewritten', sublabel: 'query',     color: 'indigo',  show: hasContextualized },
        { id: 'variants',       label: 'Expanded',  sublabel: `${debugData.query_variants?.length ?? 0} variants`, color: 'violet',  show: hasVariants },
        { id: 'retrieved',      label: 'Retrieved', sublabel: `${debugData.retrieved_chunks?.length ?? 0} chunks`, color: 'blue',    show: hasRetrieved },
        { id: 'reranked',       label: 'Reranked',  sublabel: `top ${debugData.reranked_chunks?.length ?? 0}`,    color: 'emerald', show: hasReranked },
    ];
    const steps = allSteps.filter(s => s.show);

    if (!hasAny) return null;

    return (
        <div className="mt-2">
            {/* Toggle button */}
            <button
                onClick={() => setOpen(v => !v)}
                className={`flex items-center gap-1.5 text-[11px] font-semibold transition-colors rounded-md px-2 py-1 border ${
                    open
                        ? "bg-indigo-50 border-indigo-200 text-indigo-700"
                        : "bg-slate-50 border-slate-200 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 hover:border-indigo-200"
                }`}
            >
                <Layers size={11} />
                RAG Inspector
                <span className="ml-0.5 text-[9px] font-bold bg-indigo-100 text-indigo-600 rounded px-1 py-0.5 uppercase tracking-wide">
                    {steps.length} stage{steps.length !== 1 ? "s" : ""}
                </span>
                {open ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                    >
                        <div className="mt-2 rounded-xl border border-indigo-100 bg-gradient-to-b from-indigo-50/60 to-white overflow-hidden shadow-sm">

                            {/* Pipeline flow header */}
                            <div className="px-3 pt-3 pb-2 border-b border-indigo-100 bg-white/80">
                                <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400 mb-2">Pipeline flow</p>
                                <div className="flex items-center gap-1 flex-wrap">
                                    {steps.map((step, i) => (
                                        <React.Fragment key={step.id}>
                                            <PipelineStep
                                                number={String(i + 1)}
                                                label={step.label}
                                                sublabel={step.sublabel}
                                                active={activeSection === step.id}
                                                onClick={() => setActiveSection(step.id)}
                                                color={step.color}
                                            />
                                            {i < steps.length - 1 && (
                                                <ChevronRight size={10} className="text-slate-300 shrink-0" />
                                            )}
                                        </React.Fragment>
                                    ))}
                                </div>
                            </div>

                            {/* Section content */}
                            <div className="p-3 max-h-72 overflow-y-auto">

                                {/* Contextualized query */}
                                {activeSection === 'contextualized' && debugData.contextualized_query && (
                                    <div className="space-y-2">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">Query rewriting</p>
                                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                                            <p className="text-[10px] font-semibold text-slate-400 mb-1 uppercase tracking-wide">Original</p>
                                            <p className="text-[12px] text-slate-600 leading-relaxed">{debugData.contextualized_query.original}</p>
                                        </div>
                                        <div className="flex items-center justify-center">
                                            <ChevronDown size={12} className="text-indigo-400" />
                                        </div>
                                        <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
                                            <p className="text-[10px] font-semibold text-indigo-500 mb-1 uppercase tracking-wide">Rewritten (self-contained)</p>
                                            <p className="text-[12px] text-indigo-800 leading-relaxed font-medium">{debugData.contextualized_query.rewritten}</p>
                                        </div>
                                        <p className="text-[10px] text-slate-400 leading-relaxed">
                                            Pronouns and vague references resolved so retrieval works without conversation context.
                                        </p>
                                    </div>
                                )}

                                {/* Query variants */}
                                {activeSection === 'variants' && debugData.query_variants && (
                                    <div className="space-y-2">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">
                                            Multi-query expansion — {debugData.query_variants.length} variants retrieved in parallel
                                        </p>
                                        {debugData.query_variants.map((q, i) => (
                                            <div key={i} className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-white px-3 py-2">
                                                <span className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                                                    i === 0 ? "bg-violet-500 text-white" : "bg-violet-100 text-violet-600"
                                                }`}>
                                                    {i === 0 ? "★" : i}
                                                </span>
                                                <p className="text-[11px] text-slate-700 leading-relaxed">
                                                    {q}
                                                    {i === 0 && <span className="ml-1.5 text-[9px] font-bold text-violet-500 uppercase tracking-wide bg-violet-50 px-1 py-0.5 rounded">primary</span>}
                                                </p>
                                            </div>
                                        ))}
                                        <p className="text-[10px] text-slate-400">Chunks retrieved per variant are merged and deduplicated before ranking.</p>
                                    </div>
                                )}

                                {/* Retrieved chunks */}
                                {activeSection === 'retrieved' && debugData.retrieved_chunks && (
                                    <div className="space-y-1.5">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400 mb-2">
                                            {debugData.retrieved_chunks.length} chunks — hybrid dense + BM25, merged via RRF
                                        </p>
                                        {debugData.retrieved_chunks.map((chunk, i) => (
                                            <DebugChunkRow key={i} chunk={chunk} rank={i + 1} />
                                        ))}
                                    </div>
                                )}

                                {/* Reranked chunks */}
                                {activeSection === 'reranked' && debugData.reranked_chunks && (
                                    <div className="space-y-1.5">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400 mb-2">
                                            Top {debugData.reranked_chunks.length} — cross-encoder reranked, sent to LLM as context
                                        </p>
                                        {debugData.reranked_chunks.map((chunk, i) => (
                                            <DebugChunkRow key={i} chunk={chunk} rank={i + 1} highlight={i === 0} />
                                        ))}
                                        <p className="text-[10px] text-slate-400 mt-1 pt-1 border-t border-slate-100">
                                            These chunks form the final context window passed to the LLM.
                                        </p>
                                    </div>
                                )}

                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

// ── Feedback buttons ───────────────────────────────────────────────────────────

function FeedbackButtons({ msg, projectId, sessionId, onFeedback }: {
    msg: ChatMessage;
    projectId: number;
    sessionId: number;
    onFeedback: (rating: 'up' | 'down') => void;
}) {
    const [submitting, setSubmitting] = useState(false);

    const submit = async (rating: 'up' | 'down') => {
        if (msg.feedback || submitting || !msg.messageId) return;
        setSubmitting(true);
        try {
            await api.post(
                `/api/projects/${projectId}/sessions/${sessionId}/messages/${msg.messageId}/feedback/`,
                { rating },
            );
            onFeedback(rating);
        } catch {
            toast.error("Failed to save feedback.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="flex items-center gap-1 mt-1 pl-1">
            <button
                onClick={() => submit('up')}
                disabled={!!msg.feedback || submitting || !msg.messageId}
                title="Helpful"
                className={`rounded-lg p-1 transition-colors disabled:cursor-default ${
                    msg.feedback === 'up'
                        ? 'text-green-600 bg-green-50'
                        : 'text-slate-300 hover:text-green-600 hover:bg-green-50 disabled:opacity-40'
                }`}
            >
                <ThumbsUp size={12} />
            </button>
            <button
                onClick={() => submit('down')}
                disabled={!!msg.feedback || submitting || !msg.messageId}
                title="Not helpful"
                className={`rounded-lg p-1 transition-colors disabled:cursor-default ${
                    msg.feedback === 'down'
                        ? 'text-red-500 bg-red-50'
                        : 'text-slate-300 hover:text-red-500 hover:bg-red-50 disabled:opacity-40'
                }`}
            >
                <ThumbsDown size={12} />
            </button>
        </div>
    );
}

function SourcesPanel({ sources }: { sources: ChatSource[] }) {
    const [open, setOpen] = useState(false);
    if (!sources.length) return null;

    return (
        <div className="mt-2">
            <button
                onClick={() => setOpen(v => !v)}
                className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 hover:text-primary-600 transition-colors"
            >
                <Paperclip size={11} />
                {sources.length} source{sources.length > 1 ? "s" : ""}
                {open ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                    >
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {sources.map((s, i) => (
                                <span
                                    key={i}
                                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600"
                                >
                                    <FileText size={10} className="text-slate-400" />
                                    {s.doc_name}
                                </span>
                            ))}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function MessageBubble({
    msg,
    showCitations,
    projectId,
    sessionId,
    onFeedback,
}: {
    msg: ChatMessage;
    showCitations: boolean;
    projectId: number;
    sessionId: number;
    onFeedback: (msgId: number, rating: 'up' | 'down') => void;
}) {
    const isUser = msg.role === "user";

    return (
        <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex ${isUser ? "justify-end" : "justify-start"} mb-4`}
        >
            {!isUser && (
                <div className="mr-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-100 border border-primary-200 mt-0.5">
                    <Bot size={13} className="text-primary-600" />
                </div>
            )}

            <div className={`max-w-[75%] ${isUser ? "" : "flex-1"}`}>
                <div
                    className={`rounded-2xl px-4 py-3 text-[14px] leading-relaxed ${
                        isUser
                            ? "bg-slate-900 text-white rounded-tr-sm"
                            : "bg-white border border-slate-200 text-slate-800 rounded-tl-sm shadow-sm"
                    }`}
                >
                    {msg.isStreaming && !msg.content ? (
                        /* ── Pre-stream thinking indicator ───────────────── */
                        <span className="flex items-center gap-2 text-slate-400 text-[13px]">
                            <span className="flex gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:0ms]" />
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:150ms]" />
                                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce [animation-delay:300ms]" />
                            </span>
                            {msg.thinkingStage === 'generating'
                                ? 'Generating response…'
                                : 'Searching knowledge base…'}
                        </span>
                    ) : msg.isStreaming ? (
                        /* ── Streaming tokens with cursor ────────────────── */
                        <span>
                            {msg.content}
                            <span className="inline-block w-0.5 h-4 bg-primary-500 ml-0.5 animate-pulse align-middle" />
                        </span>
                    ) : isUser ? (
                        <span style={{ whiteSpace: "pre-wrap" }}>{msg.content}</span>
                    ) : (
                        <ReactMarkdown
                            components={{
                                p:      ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                                strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
                                em:     ({ children }) => <em className="italic">{children}</em>,
                                ul:     ({ children }) => <ul className="list-disc pl-5 mb-2 space-y-0.5">{children}</ul>,
                                ol:     ({ children }) => <ol className="list-decimal pl-5 mb-2 space-y-0.5">{children}</ol>,
                                li:     ({ children }) => <li className="leading-relaxed">{children}</li>,
                                h1:     ({ children }) => <h1 className="text-base font-bold mt-3 mb-1">{children}</h1>,
                                h2:     ({ children }) => <h2 className="text-sm font-bold mt-3 mb-1">{children}</h2>,
                                h3:     ({ children }) => <h3 className="text-sm font-semibold mt-2 mb-1">{children}</h3>,
                                code:   ({ children }) => <code className="bg-primary-50 text-primary-700 px-1 py-0.5 rounded text-[13px] font-mono">{children}</code>,
                                pre:    ({ children }) => <pre className="bg-slate-100 text-slate-800 rounded-lg p-3 overflow-x-auto text-[13px] font-mono mb-2">{children}</pre>,
                                blockquote: ({ children }) => <blockquote className="border-l-4 border-slate-300 pl-3 italic text-slate-600 my-2">{children}</blockquote>,
                                hr:     () => <hr className="border-slate-200 my-3" />,
                                a:      ({ href, children }) => <a href={href} className="text-primary-600 underline" target="_blank" rel="noopener noreferrer">{children}</a>,
                            }}
                        >
                            {msg.content}
                        </ReactMarkdown>
                    )}
                </div>

                {/* No-results indicator */}
                {!isUser && !msg.isStreaming && msg.contextQuality === 'none' && (
                    <div className="mt-1.5 flex items-center gap-1.5 px-1 text-[11px] text-amber-600">
                        <Info size={11} />
                        No relevant documents found — answer may be based on general knowledge only.
                    </div>
                )}

                {!isUser && !msg.isStreaming && showCitations && msg.sources && msg.sources.length > 0 && (
                    <div className="px-1 mt-1">
                        <SourcesPanel sources={msg.sources} />
                    </div>
                )}

                {!isUser && !msg.isStreaming && msg.debugData && (
                    <div className="px-1">
                        <RAGInspector
                            debugData={msg.debugData}
                            messageId={msg.messageId}
                            projectId={projectId}
                            sessionId={sessionId}
                        />
                    </div>
                )}

                {!isUser && !msg.isStreaming && (
                    <FeedbackButtons
                        msg={msg}
                        projectId={projectId}
                        sessionId={sessionId}
                        onFeedback={(rating) => onFeedback(msg.id, rating)}
                    />
                )}

                <p className={`mt-1 text-[11px] text-slate-400 ${isUser ? "text-right" : "pl-1"}`}>
                    {msg.isStreaming
                        ? (msg.thinkingStage === 'retrieving'
                            ? 'Searching…'
                            : msg.thinkingStage === 'generating'
                            ? 'Generating…'
                            : 'Streaming…')
                        : formatRelative(msg.created_at)}
                </p>
            </div>
        </motion.div>
    );
}

function ChatSessionItem({
    session,
    active,
    onClick,
    onDelete,
    onRename,
}: {
    session: ChatSession;
    active: boolean;
    onClick: () => void;
    onDelete: () => void;
    onRename: (title: string) => void;
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const [renaming, setRenaming] = useState(false);
    const [title, setTitle] = useState(session.title);
    const inputRef = useRef<HTMLInputElement>(null);

    const submitRename = async () => {
        const trimmed = title.trim();
        if (!trimmed || trimmed === session.title) {
            setRenaming(false);
            setTitle(session.title);
            return;
        }
        onRename(trimmed);
        setRenaming(false);
    };

    useEffect(() => {
        if (renaming) setTimeout(() => inputRef.current?.select(), 50);
    }, [renaming]);

    return (
        <div
            className={`group relative flex items-center gap-2 rounded-xl px-3 py-2 cursor-pointer transition-all ${
                active ? "bg-primary-50 border border-primary-200" : "hover:bg-slate-50"
            }`}
            onClick={onClick}
        >
            <MessageSquare
                size={13}
                className={active ? "text-primary-600 shrink-0" : "text-slate-400 shrink-0"}
            />

            {renaming ? (
                <input
                    ref={inputRef}
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    onBlur={submitRename}
                    onKeyDown={e => {
                        if (e.key === "Enter") submitRename();
                        if (e.key === "Escape") {
                            setTitle(session.title);
                            setRenaming(false);
                        }
                    }}
                    onClick={e => e.stopPropagation()}
                    className="flex-1 min-w-0 rounded border border-primary-400 bg-white px-1.5 py-0.5 text-[12px] text-slate-800 outline-none"
                />
            ) : (
                <span className={`flex-1 min-w-0 truncate text-[12px] font-medium ${active ? "text-primary-700" : "text-slate-600"}`}>
                    {session.title}
                </span>
            )}

            {/* More menu */}
            <div className="relative shrink-0" onClick={e => e.stopPropagation()}>
                <button
                    onClick={() => setMenuOpen(v => !v)}
                    className={`rounded p-0.5 transition-opacity ${
                        active || menuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                    } text-slate-400 hover:text-slate-600`}
                >
                    <MoreVertical size={12} />
                </button>
                <AnimatePresence>
                    {menuOpen && (
                        <>
                            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                            <motion.div
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                className="absolute right-0 top-full z-20 mt-1 w-36 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden"
                            >
                                <button
                                    onClick={() => { setMenuOpen(false); setRenaming(true); }}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-[12px] text-slate-600 hover:bg-slate-50"
                                >
                                    <Pencil size={12} /> Rename
                                </button>
                                <button
                                    onClick={() => { setMenuOpen(false); onDelete(); }}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-[12px] text-red-600 hover:bg-red-50"
                                >
                                    <Trash2 size={12} /> Delete
                                </button>
                            </motion.div>
                        </>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}

function ChatTab({ project }: { project: Project }) {
    const [sessions, setSessions] = useState<ChatSession[]>([]);
    const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [loadingSessions, setLoadingSessions] = useState(true);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [streaming, setStreaming] = useState(false);
    const [input, setInput] = useState("");
    const [sidebarSearch, setSidebarSearch] = useState("");

    const handleFeedback = (msgId: number, rating: 'up' | 'down') => {
        setMessages(prev => prev.map(m => m.id === msgId ? { ...m, feedback: rating } : m));
    };

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const abortRef = useRef<AbortController | null>(null);

    // ── Data fetching ────────────────────────────────────────────────────────

    const fetchSessions = useCallback(async () => {
        try {
            const res = await api.get(`/api/projects/${project.id}/sessions/`);
            setSessions(res.data);
            return res.data as ChatSession[];
        } catch {
            toast.error("Failed to load chat sessions.");
            return [];
        } finally {
            setLoadingSessions(false);
        }
    }, [project.id]);

    const fetchMessages = useCallback(
        async (sessionId: number) => {
            setLoadingMessages(true);
            try {
                const res = await api.get(
                    `/api/projects/${project.id}/sessions/${sessionId}/messages/`,
                );
                // Map API fields to client-side fields so feedback buttons and
                // context quality indicators work correctly for historical messages.
                const msgs = (res.data as ChatMessage[]).map(m => ({
                    ...m,
                    messageId: m.id,
                    feedback: m.feedback_rating ?? undefined,
                    contextQuality: (m.context_quality as ChatMessage['contextQuality']) ?? undefined,
                }));
                setMessages(msgs);
            } catch {
                toast.error("Failed to load messages.");
            } finally {
                setLoadingMessages(false);
            }
        },
        [project.id],
    );

    useEffect(() => {
        fetchSessions().then(loaded => {
            if (loaded.length > 0) {
                setActiveSession(loaded[0]);
                fetchMessages(loaded[0].id);
            }
        });
    }, [fetchSessions, fetchMessages]);

    // ── Auto-scroll ──────────────────────────────────────────────────────────
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    // ── New session ──────────────────────────────────────────────────────────
    const createSession = async () => {
        try {
            const res = await api.post(`/api/projects/${project.id}/sessions/`);
            const session: ChatSession = res.data;
            setSessions(prev => [session, ...prev]);
            setActiveSession(session);
            setMessages([]);
        } catch {
            toast.error("Failed to create session.");
        }
    };

    // ── Select session ───────────────────────────────────────────────────────
    const selectSession = (session: ChatSession) => {
        if (streaming) {
            abortRef.current?.abort();
            setStreaming(false);
        }
        setActiveSession(session);
        fetchMessages(session.id);
    };

    // ── Delete session ───────────────────────────────────────────────────────
    const deleteSession = async (session: ChatSession) => {
        try {
            await api.delete(`/api/projects/${project.id}/sessions/${session.id}/`);
            const remaining = sessions.filter(s => s.id !== session.id);
            setSessions(remaining);
            if (activeSession?.id === session.id) {
                if (remaining.length > 0) {
                    setActiveSession(remaining[0]);
                    fetchMessages(remaining[0].id);
                } else {
                    setActiveSession(null);
                    setMessages([]);
                }
            }
        } catch {
            toast.error("Failed to delete session.");
        }
    };

    // ── Rename session ───────────────────────────────────────────────────────
    const renameSession = async (session: ChatSession, title: string) => {
        try {
            await api.patch(`/api/projects/${project.id}/sessions/${session.id}/`, { title });
            setSessions(prev => prev.map(s => (s.id === session.id ? { ...s, title } : s)));
            if (activeSession?.id === session.id) setActiveSession(s => s ? { ...s, title } : s);
        } catch {
            toast.error("Failed to rename session.");
        }
    };

    // ── Send message (SSE streaming) ─────────────────────────────────────────
    const sendMessage = async () => {
        if (!activeSession || !input.trim() || streaming) return;

        const text = input.trim();
        setInput("");
        if (textareaRef.current) textareaRef.current.style.height = "auto";

        // Optimistically add user message
        const userMsg: ChatMessage = {
            id: Date.now(),
            role: "user",
            content: text,
            sources: [],
            created_at: new Date().toISOString(),
        };
        const assistantId = Date.now() + 1;
        const assistantMsg: ChatMessage = {
            id: assistantId,
            role: "assistant",
            content: "",
            sources: [],
            created_at: new Date().toISOString(),
            isStreaming: true,
        };
        setMessages(prev => [...prev, userMsg, assistantMsg]);
        setStreaming(true);

        const controller = new AbortController();
        abortRef.current = controller;

        try {
            const token = tokenStore.get();
            const wsId = workspaceStore.get();

            const response = await fetch(
                `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/projects/${project.id}/sessions/${activeSession.id}/chat/`,
                {
                    method: "POST",
                    signal: controller.signal,
                    headers: {
                        "Content-Type": "application/json",
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                        ...(wsId ? { "X-Workspace-Id": String(wsId) } : {}),
                    },
                    body: JSON.stringify({ message: text }),
                },
            );

            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(errData.detail ?? `HTTP ${response.status}`);
            }

            const reader = response.body!.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            let accumulated = "";
            let finalSources: ChatSource[] = [];
            let finalDebugData: DebugData = {};
            let finalContextQuality: 'high' | 'low' | 'none' | undefined;
            let finalMessageId: number | undefined;

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";

                // ── Process all complete SSE lines from this network read ──
                // Key fix: accumulate content from ALL chunk events in this
                // batch first, then call setMessages ONCE.  React 18 batches
                // every setState inside a synchronous for-loop into a single
                // render, so calling setMessages per-token means the user
                // only sees the final accumulated text — not a token-by-token
                // stream.  One setMessages per reader.read() guarantees one
                // render per network delivery (~16 ms), which IS smooth.
                let gotChunks = false;
                let done_ = false;
                let error_: string | null = null;

                for (const line of lines) {
                    if (!line.startsWith("data: ")) continue;
                    const data = line.slice(6).trim();
                    if (!data) continue;

                    try {
                        const event = JSON.parse(data);

                        if (event.type === "chunk") {
                            accumulated += event.content;
                            gotChunks = true;
                        } else if (event.type === "thinking") {
                            const stage = event.stage as 'retrieving' | 'generating';
                            setMessages(prev =>
                                prev.map(m =>
                                    m.id === assistantId
                                        ? { ...m, thinkingStage: stage }
                                        : m,
                                ),
                            );
                        } else if (event.type === "debug") {
                            // Accumulate debug data across stages
                            const stage = event.stage as string;
                            if (stage === 'contextualized_query' && event.data) {
                                finalDebugData = { ...finalDebugData, contextualized_query: event.data as ContextualizedQuery };
                            } else if (stage === 'query_variants' && event.data?.variants) {
                                finalDebugData = { ...finalDebugData, query_variants: event.data.variants };
                            } else if (stage === 'retrieved' && event.data?.chunks) {
                                finalDebugData = { ...finalDebugData, retrieved_chunks: event.data.chunks };
                            } else if (stage === 'reranked' && event.data?.chunks) {
                                finalDebugData = { ...finalDebugData, reranked_chunks: event.data.chunks };
                            }
                        } else if (event.type === "done") {
                            finalSources = event.sources ?? [];
                            finalContextQuality = event.context_quality;
                            finalMessageId = event.message_id;
                            done_ = true;
                        } else if (event.type === "error") {
                            error_ = event.message ?? "Unknown error from server.";
                        }
                    } catch (parseErr) {
                        if (parseErr instanceof SyntaxError) continue;
                        throw parseErr;
                    }
                }

                // ── Single state update for this network read ─────────────
                if (error_) throw new Error(error_);

                if (done_) {
                    const hasDebug = Object.keys(finalDebugData).length > 0;
                    setMessages(prev =>
                        prev.map(m =>
                            m.id === assistantId
                                ? {
                                      ...m,
                                      content: accumulated,
                                      sources: finalSources,
                                      isStreaming: false,
                                      thinkingStage: null,
                                      created_at: new Date().toISOString(),
                                      contextQuality: finalContextQuality,
                                      messageId: finalMessageId,
                                      ...(hasDebug ? { debugData: finalDebugData } : {}),
                                  }
                                : m,
                        ),
                    );
                    fetchSessions();
                } else if (gotChunks) {
                    setMessages(prev =>
                        prev.map(m =>
                            m.id === assistantId
                                ? { ...m, content: accumulated, thinkingStage: null }
                                : m,
                        ),
                    );
                }
            }
        } catch (err: any) {
            if (err.name === "AbortError") {
                // User cancelled
                setMessages(prev => prev.filter(m => m.id !== assistantId));
                return;
            }
            setMessages(prev => prev.filter(m => m.id !== assistantId));
            toast.error(err.message ?? "Failed to send message.");
        } finally {
            setStreaming(false);
            abortRef.current = null;
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    const autoResize = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        setInput(e.target.value);
        const el = e.target;
        el.style.height = "auto";
        el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    };

    const filteredSessions = sidebarSearch.trim()
        ? sessions.filter(s => s.title.toLowerCase().includes(sidebarSearch.toLowerCase()))
        : sessions;

    return (
        <div className="flex h-full min-h-0 flex-1">
            {/* ── Session sidebar ──────────────────────────────────────────── */}
            <div className="hidden md:flex w-56 shrink-0 flex-col border-r border-slate-200 bg-white">
                <div className="flex items-center justify-between px-3 py-3 border-b border-slate-100">
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                        Sessions
                    </p>
                    <button
                        onClick={createSession}
                        title="New chat"
                        className="rounded-lg p-1 text-slate-400 hover:bg-primary-50 hover:text-primary-600 transition-colors"
                    >
                        <Plus size={14} />
                    </button>
                </div>

                {/* Search */}
                {sessions.length > 4 && (
                    <div className="px-2 pt-2">
                        <div className="relative">
                            <Search size={11} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                value={sidebarSearch}
                                onChange={e => setSidebarSearch(e.target.value)}
                                placeholder="Search…"
                                className="w-full rounded-lg border border-slate-200 pl-7 pr-2 py-1.5 text-[12px] text-slate-700 placeholder:text-slate-400 outline-none focus:border-primary-400"
                            />
                        </div>
                    </div>
                )}

                <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
                    {loadingSessions ? (
                        <div className="flex justify-center py-6">
                            <Loader2 size={16} className="animate-spin text-slate-300" />
                        </div>
                    ) : filteredSessions.length === 0 ? (
                        <p className="px-2 py-4 text-[12px] text-center text-slate-400">
                            {sessions.length === 0 ? "No sessions yet" : "No matches"}
                        </p>
                    ) : (
                        filteredSessions.map(s => (
                            <ChatSessionItem
                                key={s.id}
                                session={s}
                                active={activeSession?.id === s.id}
                                onClick={() => selectSession(s)}
                                onDelete={() => deleteSession(s)}
                                onRename={title => renameSession(s, title)}
                            />
                        ))
                    )}
                </div>
            </div>

            {/* ── Chat area ────────────────────────────────────────────────── */}
            <div className="flex flex-1 flex-col min-h-0 bg-slate-50">
                {activeSession ? (
                    <>
                        {/* Messages */}
                        <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
                            {loadingMessages ? (
                                <div className="flex justify-center py-12">
                                    <Loader2 size={20} className="animate-spin text-slate-400" />
                                </div>
                            ) : messages.length === 0 ? (
                                <motion.div
                                    initial={{ opacity: 0, y: 16 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="flex flex-col items-center justify-center h-full min-h-[400px] text-center"
                                >
                                    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 border border-primary-100">
                                        <Sparkles size={28} className="text-primary-500" />
                                    </div>
                                    <h3 className="font-heading text-[18px] font-bold text-slate-800 mb-2">
                                        Ask anything
                                    </h3>
                                    <p className="text-[13px] text-slate-500 max-w-xs leading-relaxed">
                                        {project.ready_document_count > 0
                                            ? `Your knowledge base has ${project.ready_document_count} document${project.ready_document_count > 1 ? "s" : ""} ready. Start chatting!`
                                            : "Upload documents to the knowledge base first, then ask questions about them."}
                                    </p>
                                </motion.div>
                            ) : (
                                <div className="max-w-3xl mx-auto">
                                    <AnimatePresence initial={false}>
                                        {messages.map(msg => (
                                            <MessageBubble
                                                key={msg.id}
                                                msg={msg}
                                                showCitations={project.show_citations}
                                                projectId={project.id}
                                                sessionId={activeSession!.id}
                                                onFeedback={handleFeedback}
                                            />
                                        ))}
                                    </AnimatePresence>
                                    <div ref={messagesEndRef} />
                                </div>
                            )}
                        </div>

                        {/* Input bar */}
                        <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 md:px-8">
                            <div className="max-w-3xl mx-auto">
                                <div
                                    className={`flex items-end gap-2 rounded-2xl border bg-white transition-all ${
                                        streaming
                                            ? "border-primary-300 ring-2 ring-primary-100"
                                            : "border-slate-200 focus-within:border-primary-400 focus-within:ring-2 focus-within:ring-primary-100"
                                    }`}
                                >
                                    <textarea
                                        ref={textareaRef}
                                        value={input}
                                        onChange={autoResize}
                                        onKeyDown={handleKeyDown}
                                        placeholder={
                                            streaming
                                                ? "Waiting for response…"
                                                : "Ask a question about your documents… (Enter to send, Shift+Enter for new line)"
                                        }
                                        disabled={streaming}
                                        rows={1}
                                        className="flex-1 resize-none bg-transparent px-4 py-3 text-[14px] text-slate-800 placeholder:text-slate-400 outline-none disabled:cursor-not-allowed"
                                        style={{ maxHeight: "180px" }}
                                    />
                                    <div className="shrink-0 px-2 pb-2 flex items-center gap-1">
                                        {streaming && (
                                            <button
                                                onClick={() => abortRef.current?.abort()}
                                                className="rounded-lg p-2 text-red-500 hover:bg-red-50 transition-colors"
                                                title="Stop generation"
                                            >
                                                <X size={15} />
                                            </button>
                                        )}
                                        <button
                                            onClick={sendMessage}
                                            disabled={!input.trim() || streaming}
                                            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white disabled:opacity-40 hover:bg-slate-800 disabled:cursor-not-allowed transition-all"
                                        >
                                            {streaming ? (
                                                <Loader2 size={16} className="animate-spin" />
                                            ) : (
                                                <Send size={15} />
                                            )}
                                        </button>
                                    </div>
                                </div>
                                <p className="mt-1.5 text-center text-[11px] text-slate-400">
                                    Powered by {project.model} · Answers grounded in your knowledge base
                                </p>
                            </div>
                        </div>
                    </>
                ) : (
                    /* No session selected */
                    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center p-8">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 border border-primary-100">
                            <MessageSquare size={28} className="text-primary-400" />
                        </div>
                        <div>
                            <h3 className="font-heading text-[18px] font-bold text-slate-800 mb-1">
                                Start a conversation
                            </h3>
                            <p className="text-[13px] text-slate-500 max-w-xs">
                                Create a new session to start chatting with your knowledge base.
                            </p>
                        </div>
                        <button
                            onClick={createSession}
                            className="flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-[14px] font-semibold text-white hover:bg-slate-800 transition-colors"
                        >
                            <Plus size={15} />
                            New chat
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Evaluation Tab ────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

type EvalView =
    | { screen: "sets" }
    | { screen: "set"; setId: number; setName: string }
    | { screen: "run"; setId: number; setName: string; runId: number };

function EvaluationTab({ project }: { project: Project }) {
    const [view, setView] = useState<EvalView>({ screen: "sets" });
    return (
        <div className="p-6 max-w-3xl mx-auto w-full space-y-6">
            <AnimatePresence mode="wait">
                {view.screen === "sets" && (
                    <motion.div key="sets" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.15 }}>
                        <EvalSetsScreen project={project} onOpen={(id, name) => setView({ screen: "set", setId: id, setName: name })} />
                    </motion.div>
                )}
                {view.screen === "set" && (
                    <motion.div key="set" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.15 }}>
                        <EvalSetScreen
                            project={project}
                            setId={view.setId}
                            setName={view.setName}
                            onBack={() => setView({ screen: "sets" })}
                            onOpenRun={(runId) => setView({ screen: "run", setId: view.setId, setName: view.setName, runId })}
                        />
                    </motion.div>
                )}
                {view.screen === "run" && (
                    <motion.div key="run" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.15 }}>
                        <EvalRunScreen
                            project={project}
                            setId={view.setId}
                            runId={view.runId}
                            onBack={() => setView({ screen: "set", setId: view.setId, setName: view.setName })}
                        />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

// ── Eval Sets list screen ─────────────────────────────────────────────────────

function EvalSetsScreen({
    project,
    onOpen,
}: {
    project: Project;
    onOpen: (id: number, name: string) => void;
}) {
    const [sets, setSets] = useState<EvaluationSetListItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);
    const [newName, setNewName] = useState("");
    const [newDesc, setNewDesc] = useState("");
    const [saving, setSaving] = useState(false);

    const load = useCallback(() => {
        setLoading(true);
        api.get(`/api/projects/${project.id}/eval-sets/`)
            .then(res => setSets(res.data))
            .catch(() => toast.error("Failed to load evaluation sets."))
            .finally(() => setLoading(false));
    }, [project.id]);

    useEffect(() => { load(); }, [load]);

    const create = async () => {
        const name = newName.trim();
        if (!name) return;
        setSaving(true);
        try {
            await api.post(`/api/projects/${project.id}/eval-sets/`, { name, description: newDesc.trim() });
            setCreating(false);
            setNewName("");
            setNewDesc("");
            load();
        } catch {
            toast.error("Failed to create evaluation set.");
        } finally {
            setSaving(false);
        }
    };

    const del = async (id: number) => {
        if (!confirm("Delete this evaluation set and all its cases?")) return;
        try {
            await api.delete(`/api/projects/${project.id}/eval-sets/${id}/`);
            setSets(s => s.filter(x => x.id !== id));
        } catch {
            toast.error("Failed to delete set.");
        }
    };

    const fmtScore = (v: number | null) => v == null ? "—" : `${Math.round(v * 100)}%`;

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="font-heading text-[16px] font-bold text-slate-800">Evaluation</h2>
                    <p className="text-[13px] text-slate-500 mt-0.5">Build Q/A test sets and measure retrieval + answer quality.</p>
                </div>
                <button
                    onClick={() => setCreating(true)}
                    className="flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-primary-700 transition-colors"
                >
                    <Plus size={14} />
                    New set
                </button>
            </div>

            {creating && (
                <div className="rounded-xl border border-primary-200 bg-primary-50/40 p-4 space-y-3">
                    <p className="text-[13px] font-semibold text-slate-700">New evaluation set</p>
                    <input
                        autoFocus
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        onKeyDown={e => e.key === "Enter" && create()}
                        placeholder="Set name…"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-400"
                    />
                    <input
                        value={newDesc}
                        onChange={e => setNewDesc(e.target.value)}
                        placeholder="Description (optional)…"
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-400"
                    />
                    <div className="flex items-center gap-2">
                        <button
                            onClick={create}
                            disabled={saving || !newName.trim()}
                            className="flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-primary-700 disabled:opacity-50 transition-colors"
                        >
                            {saving ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                            Create
                        </button>
                        <button onClick={() => { setCreating(false); setNewName(""); setNewDesc(""); }} className="rounded-lg px-3 py-1.5 text-[13px] text-slate-500 hover:text-slate-700 transition-colors">
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {loading ? (
                <div className="flex h-40 items-center justify-center">
                    <Loader2 size={20} className="animate-spin text-slate-300" />
                </div>
            ) : sets.length === 0 ? (
                <div className="flex h-40 flex-col items-center justify-center gap-2 text-slate-400 rounded-xl border border-dashed border-slate-200 bg-white">
                    <FlaskConical size={24} className="text-slate-300" />
                    <p className="text-[13px]">No evaluation sets yet.</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {sets.map(s => (
                        <div
                            key={s.id}
                            className="rounded-xl border border-slate-200 bg-white p-4 flex items-center gap-4 group hover:border-primary-300 transition-colors cursor-pointer"
                            onClick={() => onOpen(s.id, s.name)}
                        >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 border border-violet-100">
                                <ListChecks size={15} className="text-violet-600" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-[14px] font-semibold text-slate-800 truncate">{s.name}</p>
                                <p className="text-[11px] text-slate-400">{s.case_count} case{s.case_count !== 1 ? "s" : ""}</p>
                            </div>
                            {s.last_run && (
                                <div className="flex items-center gap-4 text-center shrink-0">
                                    <div>
                                        <p className="text-[13px] font-bold text-green-600">{fmtScore(s.last_run.retrieval_score)}</p>
                                        <p className="text-[10px] text-slate-400">retrieval</p>
                                    </div>
                                    <div>
                                        <p className="text-[13px] font-bold text-blue-600">{fmtScore(s.last_run.answer_score)}</p>
                                        <p className="text-[10px] text-slate-400">answer</p>
                                    </div>
                                </div>
                            )}
                            <div className="flex items-center gap-1">
                                <button
                                    onClick={e => { e.stopPropagation(); del(s.id); }}
                                    className="rounded-md p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                                >
                                    <Trash2 size={13} />
                                </button>
                                <ChevronRight size={14} className="text-slate-300 group-hover:text-primary-400 transition-colors" />
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ── Eval Set detail screen ────────────────────────────────────────────────────

function EvalSetScreen({
    project,
    setId,
    setName,
    onBack,
    onOpenRun,
}: {
    project: Project;
    setId: number;
    setName: string;
    onBack: () => void;
    onOpenRun: (runId: number) => void;
}) {
    const [cases, setCases] = useState<EvaluationCase[]>([]);
    const [runs, setRuns] = useState<EvaluationRunListItem[]>([]);
    const [loadingCases, setLoadingCases] = useState(true);
    const [loadingRuns, setLoadingRuns] = useState(true);
    const [addingCase, setAddingCase] = useState(false);
    const [running, setRunning] = useState(false);
    const [newQ, setNewQ] = useState("");
    const [newA, setNewA] = useState("");
    const [savingCase, setSavingCase] = useState(false);

    const loadCases = useCallback(() => {
        setLoadingCases(true);
        api.get(`/api/projects/${project.id}/eval-sets/${setId}/cases/`)
            .then(res => setCases(res.data))
            .catch(() => toast.error("Failed to load cases."))
            .finally(() => setLoadingCases(false));
    }, [project.id, setId]);

    const loadRuns = useCallback((silent = false) => {
        if (!silent) setLoadingRuns(true);
        return api.get(`/api/projects/${project.id}/eval-sets/${setId}/runs/`)
            .then(res => { setRuns(res.data); return res.data as EvaluationRunListItem[]; })
            .catch(() => [] as EvaluationRunListItem[])
            .finally(() => { if (!silent) setLoadingRuns(false); });
    }, [project.id, setId]);

    useEffect(() => { loadCases(); loadRuns(); }, [loadCases, loadRuns]);

    // Poll every 3 s while any run is pending or running
    useEffect(() => {
        const hasActive = runs.some(r => r.status === 'pending' || r.status === 'running');
        if (!hasActive) return;
        const timer = setInterval(async () => {
            const fresh = await loadRuns(true);
            const stillActive = fresh.some(r => r.status === 'pending' || r.status === 'running');
            if (!stillActive) clearInterval(timer);
        }, 3000);
        return () => clearInterval(timer);
    }, [runs, loadRuns]);

    const addCase = async () => {
        if (!newQ.trim()) return;
        setSavingCase(true);
        try {
            await api.post(`/api/projects/${project.id}/eval-sets/${setId}/cases/`, {
                question: newQ.trim(),
                expected_answer: newA.trim(),
                expected_sources: [],
            });
            setAddingCase(false);
            setNewQ("");
            setNewA("");
            loadCases();
        } catch {
            toast.error("Failed to add case.");
        } finally {
            setSavingCase(false);
        }
    };

    const deleteCase = async (cid: number) => {
        try {
            await api.delete(`/api/projects/${project.id}/eval-sets/${setId}/cases/${cid}/`);
            setCases(c => c.filter(x => x.id !== cid));
        } catch {
            toast.error("Failed to delete case.");
        }
    };

    const triggerRun = async () => {
        setRunning(true);
        try {
            const res = await api.post(`/api/projects/${project.id}/eval-sets/${setId}/runs/`);
            toast.success("Evaluation started.");
            setRuns(r => [res.data, ...r]);
        } catch (err: unknown) {
            const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
            toast.error(msg || "Failed to start run.");
        } finally {
            setRunning(false);
        }
    };

    const fmtScore = (v: number | null) => v == null ? "—" : `${Math.round(v * 100)}%`;
    const statusBadge = (s: string) => {
        if (s === "completed") return <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-700"><CheckCircle2 size={10} />Done</span>;
        if (s === "running")   return <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700"><Loader2 size={10} className="animate-spin" />Running</span>;
        if (s === "failed")    return <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-600"><AlertTriangle size={10} />Failed</span>;
        return <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500"><Clock size={10} />Pending</span>;
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div>
                <button onClick={onBack} className="flex items-center gap-1.5 text-[12px] text-slate-400 hover:text-slate-600 mb-3 transition-colors">
                    <ArrowLeft size={13} /> Back to sets
                </button>
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="font-heading text-[16px] font-bold text-slate-800">{setName}</h2>
                        <p className="text-[13px] text-slate-500 mt-0.5">{cases.length} test case{cases.length !== 1 ? "s" : ""}</p>
                    </div>
                    <button
                        onClick={triggerRun}
                        disabled={running || cases.length === 0}
                        className="flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-green-700 disabled:opacity-50 transition-colors"
                    >
                        {running ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                        Run evaluation
                    </button>
                </div>
            </div>

            {/* Cases */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
                    <div className="flex items-center gap-2">
                        <ListChecks size={13} className="text-slate-400" />
                        <span className="text-[13px] font-semibold text-slate-700">Test cases</span>
                    </div>
                    <button
                        onClick={() => setAddingCase(true)}
                        className="flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2.5 py-1 text-[12px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                        <Plus size={12} /> Add case
                    </button>
                </div>

                {addingCase && (
                    <div className="p-4 border-b border-slate-100 bg-primary-50/30 space-y-2">
                        <textarea
                            autoFocus
                            value={newQ}
                            onChange={e => setNewQ(e.target.value)}
                            placeholder="Question…"
                            rows={2}
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none"
                        />
                        <textarea
                            value={newA}
                            onChange={e => setNewA(e.target.value)}
                            placeholder="Expected answer (optional — used for similarity scoring)…"
                            rows={2}
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none"
                        />
                        <div className="flex items-center gap-2">
                            <button
                                onClick={addCase}
                                disabled={savingCase || !newQ.trim()}
                                className="flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-[13px] font-medium text-white hover:bg-primary-700 disabled:opacity-50 transition-colors"
                            >
                                {savingCase ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                                Save
                            </button>
                            <button onClick={() => { setAddingCase(false); setNewQ(""); setNewA(""); }} className="rounded-lg px-3 py-1.5 text-[13px] text-slate-500 hover:text-slate-700 transition-colors">
                                Cancel
                            </button>
                        </div>
                    </div>
                )}

                {loadingCases ? (
                    <div className="flex h-24 items-center justify-center">
                        <Loader2 size={18} className="animate-spin text-slate-300" />
                    </div>
                ) : cases.length === 0 ? (
                    <div className="flex h-24 flex-col items-center justify-center gap-1.5 text-slate-400">
                        <p className="text-[13px]">No cases yet — add your first Q/A pair.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {cases.map((c, i) => (
                            <div key={c.id} className="flex items-start gap-3 px-4 py-3 group">
                                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-50 text-[10px] font-bold text-violet-500">
                                    {i + 1}
                                </span>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[13px] font-medium text-slate-800">{c.question}</p>
                                    {c.expected_answer && (
                                        <p className="text-[12px] text-slate-400 mt-0.5 line-clamp-2">{c.expected_answer}</p>
                                    )}
                                </div>
                                <button
                                    onClick={() => deleteCase(c.id)}
                                    className="rounded-md p-1 text-slate-300 hover:bg-red-50 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all shrink-0"
                                >
                                    <Trash2 size={12} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Runs */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100 bg-slate-50">
                    <History size={13} className="text-slate-400" />
                    <span className="text-[13px] font-semibold text-slate-700">Run history</span>
                </div>
                {loadingRuns ? (
                    <div className="flex h-20 items-center justify-center">
                        <Loader2 size={18} className="animate-spin text-slate-300" />
                    </div>
                ) : runs.length === 0 ? (
                    <div className="flex h-20 items-center justify-center">
                        <p className="text-[13px] text-slate-400">No runs yet.</p>
                    </div>
                ) : (
                    <div className="divide-y divide-slate-100">
                        {runs.map(r => (
                            <div
                                key={r.id}
                                className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50 cursor-pointer transition-colors group"
                                onClick={() => r.status === "completed" && onOpenRun(r.id)}
                            >
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        {statusBadge(r.status)}
                                        <span className="text-[12px] text-slate-400">{formatRelative(r.started_at)}</span>
                                    </div>
                                    <p className="text-[11px] text-slate-400 mt-0.5">{r.total_cases} case{r.total_cases !== 1 ? "s" : ""}</p>
                                    {r.status === "failed" && r.error_message && (
                                        <p className="text-[11px] text-red-500 mt-0.5 truncate">{r.error_message}</p>
                                    )}
                                </div>
                                {r.status === "completed" && (
                                    <div className="flex items-center gap-4 text-center shrink-0">
                                        <div>
                                            <p className="text-[14px] font-bold text-green-600">{fmtScore(r.retrieval_score)}</p>
                                            <p className="text-[10px] text-slate-400">retrieval</p>
                                        </div>
                                        <div>
                                            <p className="text-[14px] font-bold text-blue-600">{fmtScore(r.answer_score)}</p>
                                            <p className="text-[10px] text-slate-400">answer</p>
                                        </div>
                                        <ChevronRight size={14} className="text-slate-300 group-hover:text-primary-400 transition-colors" />
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

// ── Eval Run detail screen ────────────────────────────────────────────────────

function EvalRunScreen({
    project,
    setId,
    runId,
    onBack,
}: {
    project: Project;
    setId: number;
    runId: number;
    onBack: () => void;
}) {
    const [run, setRun] = useState<EvaluationRun | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        api.get(`/api/projects/${project.id}/eval-sets/${setId}/runs/${runId}/`)
            .then(res => setRun(res.data))
            .catch(() => toast.error("Failed to load run."))
            .finally(() => setLoading(false));
    }, [project.id, setId, runId]);

    if (loading) {
        return (
            <div className="flex h-64 items-center justify-center">
                <Loader2 size={20} className="animate-spin text-slate-300" />
            </div>
        );
    }

    if (!run) return null;

    const fmtScore = (v: number | null) => v == null ? "—" : `${Math.round(v * 100)}%`;
    const fmtSim = (v: number | null) => v == null ? "—" : `${Math.round(v * 100)}%`;

    return (
        <div className="space-y-6">
            <div>
                <button onClick={onBack} className="flex items-center gap-1.5 text-[12px] text-slate-400 hover:text-slate-600 mb-3 transition-colors">
                    <ArrowLeft size={13} /> Back to set
                </button>
                <h2 className="font-heading text-[16px] font-bold text-slate-800">Run results</h2>
                <p className="text-[13px] text-slate-500 mt-0.5">{formatRelative(run.started_at)} · {run.total_cases} cases</p>
            </div>

            {/* Score summary */}
            <div className="grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-center">
                    <p className="text-[28px] font-bold text-green-700">{fmtScore(run.retrieval_score)}</p>
                    <p className="text-[12px] text-green-600 font-medium mt-0.5">Retrieval score</p>
                    <p className="text-[11px] text-green-500 mt-1">% cases with relevant doc retrieved</p>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-center">
                    <p className="text-[28px] font-bold text-blue-700">{fmtScore(run.answer_score)}</p>
                    <p className="text-[12px] text-blue-600 font-medium mt-0.5">Answer score</p>
                    <p className="text-[11px] text-blue-500 mt-1">Avg cosine similarity to expected</p>
                </div>
            </div>

            {/* Per-case results */}
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100 bg-slate-50">
                    <Trophy size={13} className="text-amber-500" />
                    <span className="text-[13px] font-semibold text-slate-700">Case results</span>
                </div>
                <div className="divide-y divide-slate-100">
                    {run.results.map((r, i) => (
                        <EvalCaseResultRow key={r.id} result={r} index={i} fmtSim={fmtSim} />
                    ))}
                </div>
            </div>
        </div>
    );
}

function EvalCaseResultRow({
    result,
    index,
    fmtSim,
}: {
    result: EvaluationCaseResult;
    index: number;
    fmtSim: (v: number | null) => string;
}) {
    const [expanded, setExpanded] = useState(false);

    return (
        <div className="border-b border-slate-100 last:border-b-0">
            <button
                onClick={() => setExpanded(v => !v)}
                className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-slate-50 transition-colors"
            >
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-500">
                    {index + 1}
                </span>
                <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-slate-800 truncate">{result.question}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${result.retrieval_hit ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                        {result.retrieval_hit ? <CheckCircle2 size={9} /> : <X size={9} />}
                        {result.retrieval_hit ? "Hit" : "Miss"}
                    </span>
                    <span className="text-[12px] font-bold text-blue-600 w-9 text-right">{fmtSim(result.answer_similarity)}</span>
                    {expanded ? <ChevronUp size={12} className="text-slate-400" /> : <ChevronDown size={12} className="text-slate-400" />}
                </div>
            </button>
            {expanded && (
                <div className="px-4 pb-4 pt-1 space-y-3 bg-slate-50/50 border-t border-slate-100">
                    {result.expected_answer && (
                        <div>
                            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1">Expected answer</p>
                            <p className="text-[12px] text-slate-600 leading-relaxed">{result.expected_answer}</p>
                        </div>
                    )}
                    <div>
                        <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1">Actual answer</p>
                        <p className="text-[12px] text-slate-600 leading-relaxed">{result.actual_answer || "—"}</p>
                    </div>
                    {result.retrieved_sources.length > 0 && (
                        <div>
                            <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1">Retrieved sources</p>
                            <div className="flex flex-wrap gap-1">
                                {result.retrieved_sources.map(s => (
                                    <span key={s.doc_id} className="inline-flex items-center gap-1 rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600">
                                        <FileText size={9} className="text-slate-400" />
                                        {s.doc_name}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                    {result.latency_ms != null && (
                        <p className="text-[11px] text-slate-400"><Clock size={10} className="inline mr-1" />{result.latency_ms}ms</p>
                    )}
                </div>
            )}
        </div>
    );
}

// ══════════════════════════════════════════════════════════════════════════════
// ── Main Page ─────────────────────────────────────────────────────────────────
// ══════════════════════════════════════════════════════════════════════════════

type Tab = "knowledge" | "chat" | "embed" | "analytics" | "eval" | "settings";

export default function ProjectWorkspacePage() {
    const { status } = useSession();
    const router = useRouter();
    const params = useParams();
    const projectId = Number(params.id);

    const [project, setProject] = useState<Project | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<Tab>("knowledge");

    useEffect(() => {
        if (status === "unauthenticated") router.replace("/login");
    }, [status, router]);

    useEffect(() => {
        if (status !== "authenticated" || !projectId) return;
        api.get(`/api/projects/${projectId}/`)
            .then(res => setProject(res.data))
            .catch(() => {
                toast.error("Project not found.");
                router.replace("/projects");
            })
            .finally(() => setLoading(false));
    }, [status, projectId, router]);

    if (status === "loading" || loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50">
                <Loader2 size={24} className="animate-spin text-slate-400" />
            </div>
        );
    }

    if (!project) return null;

    const TABS: { key: Tab; label: string; icon: typeof FileText }[] = [
        { key: "knowledge",  label: "Knowledge Base", icon: FileText },
        { key: "chat",       label: "Chat",           icon: MessageSquare },
        { key: "embed",      label: "Embed",          icon: Code2 },
        { key: "analytics",  label: "Analytics",      icon: BarChart2 },
        { key: "eval",       label: "Evaluation",     icon: FlaskConical },
        { key: "settings",   label: "Settings",       icon: Settings },
    ];

    return (
        <div className="flex h-screen flex-col bg-slate-50 overflow-hidden">
            {/* ── Top bar ────────────────────────────────────────────────────── */}
            <div className="shrink-0 flex items-center gap-4 border-b border-slate-200 bg-white px-4 py-3 md:px-6">
                <button
                    onClick={() => router.push("/projects")}
                    className="flex items-center gap-1.5 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                >
                    <ArrowLeft size={16} />
                </button>

                <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 border border-primary-100">
                        <Bot size={16} className="text-primary-600" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="font-heading text-[15px] font-bold text-slate-900 truncate">
                            {project.name}
                        </h1>
                        {project.description && (
                            <p className="text-[11px] text-slate-400 truncate">{project.description}</p>
                        )}
                    </div>
                </div>

                {/* Tabs */}
                <div className="ml-auto flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
                    {TABS.map(({ key, label, icon: Icon }) => (
                        <button
                            key={key}
                            onClick={() => setActiveTab(key)}
                            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-all ${
                                activeTab === key
                                    ? "bg-white text-slate-900 shadow-sm"
                                    : "text-slate-500 hover:text-slate-700"
                            }`}
                        >
                            <Icon size={13} />
                            <span className="hidden sm:inline">{label}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* ── Tab content ────────────────────────────────────────────────── */}
            <div className="flex min-h-0 flex-1 overflow-hidden">
                <AnimatePresence mode="wait">
                    {activeTab === "knowledge" ? (
                        <motion.div
                            key="knowledge"
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            transition={{ duration: 0.15 }}
                            className="flex-1 overflow-y-auto"
                        >
                            <KnowledgeBaseTab project={project} />
                        </motion.div>
                    ) : activeTab === "chat" ? (
                        <motion.div
                            key="chat"
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.15 }}
                            className="flex flex-1 min-h-0"
                        >
                            <ChatTab project={project} />
                        </motion.div>
                    ) : activeTab === "embed" ? (
                        <motion.div
                            key="embed"
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.15 }}
                            className="flex-1 overflow-y-auto"
                        >
                            <EmbedTab project={project} />
                        </motion.div>
                    ) : activeTab === "eval" ? (
                        <motion.div
                            key="eval"
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.15 }}
                            className="flex-1 overflow-y-auto"
                        >
                            <EvaluationTab project={project} />
                        </motion.div>
                    ) : activeTab === "analytics" ? (
                        <motion.div
                            key="analytics"
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.15 }}
                            className="flex-1 overflow-y-auto"
                        >
                            <AnalyticsTab project={project} />
                        </motion.div>
                    ) : (
                        <motion.div
                            key="settings"
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.15 }}
                            className="flex-1 overflow-y-auto"
                        >
                            <SettingsTab
                                project={project}
                                onUpdate={setProject}
                                onDelete={() => router.push("/projects")}
                            />
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}
