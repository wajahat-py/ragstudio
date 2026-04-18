"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
    Plus, Search, Bot, Loader2, X, ChevronRight,
    Trash2, AlertTriangle, FileText, MessageSquare,
    Settings2, Pencil, Cpu, Sparkles, Zap, BookOpen,
    HeadphonesIcon, Users, FlaskConical,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "@/components/Sidebar";
import { api } from "@/services/api";
import type { Project, ProjectForm, ModelChoice, ChunkingStrategy } from "@/types/project";

// ── Constants ─────────────────────────────────────────────────────────────────

const DEFAULT_FORM: ProjectForm = {
    name: "",
    description: "",
    system_prompt:
        "You are a helpful assistant with access to the provided knowledge base. " +
        "Answer questions accurately and concisely based on the available documents. " +
        "When referencing specific information, mention the source document name. " +
        "If the knowledge base doesn't contain enough information to fully answer the question, " +
        "say so clearly while providing what help you can.",
    model: "gpt-4o-mini",
    temperature: 0.1,
    similarity_top_k: 5,
    show_citations: true,
    chunking_strategy: "sentence",
    hybrid_search_enabled: true,
    reranker_enabled: false,
    use_hyde: false,
    use_multi_query: false,
};

const CHUNKING_OPTIONS: { value: ChunkingStrategy; label: string; description: string }[] = [
    { value: "sentence",        label: "Sentence Splitter",       description: "Default — splits on sentence boundaries" },
    { value: "recursive",       label: "Recursive Character",     description: "Splits on separators hierarchically" },
    { value: "sentence_window", label: "Sentence Window",         description: "Retrieves surrounding sentences for context" },
    { value: "parent_document", label: "Parent Document",         description: "Retrieves full parent chunk on match" },
];

const MODEL_OPTIONS: { value: ModelChoice; label: string; description: string }[] = [
    { value: "gpt-4o-mini", label: "GPT-4o Mini", description: "Fast & affordable" },
    { value: "gpt-4o",      label: "GPT-4o",      description: "Most capable" },
    { value: "gpt-4-turbo", label: "GPT-4 Turbo", description: "High performance" },
];

// ── Use-case templates ────────────────────────────────────────────────────────

interface Template {
    id: string;
    label: string;
    emoji: string;
    description: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    form: Omit<ProjectForm, "name" | "description">;
}

const TEMPLATES: Template[] = [
    {
        id: "customer-support",
        label: "Customer Support",
        emoji: "🎧",
        icon: HeadphonesIcon,
        description: "Handle customer inquiries from your docs",
        form: {
            system_prompt:
                "You are a friendly customer support assistant. Answer customer questions accurately and helpfully using the provided documentation. Be concise and professional. If you cannot find the answer, apologise and suggest the customer contact support directly.",
            model: "gpt-4o-mini",
            temperature: 0.3,
            similarity_top_k: 5,
            show_citations: true,
            chunking_strategy: "sentence",
            hybrid_search_enabled: true,
            reranker_enabled: false,
            use_hyde: false,
            use_multi_query: false,
        },
    },
    {
        id: "internal-kb",
        label: "Internal Knowledge",
        emoji: "🏢",
        icon: Users,
        description: "Help employees find company information fast",
        form: {
            system_prompt:
                "You are an internal knowledge assistant. Help employees find accurate information from company documents, policies, and procedures. Always cite the specific document you are referencing. Be precise and acknowledge when information is incomplete or unclear.",
            model: "gpt-4o-mini",
            temperature: 0.1,
            similarity_top_k: 7,
            show_citations: true,
            chunking_strategy: "sentence",
            hybrid_search_enabled: true,
            reranker_enabled: false,
            use_hyde: false,
            use_multi_query: true,
        },
    },
    {
        id: "docs-qa",
        label: "Docs / API Q&A",
        emoji: "📖",
        icon: BookOpen,
        description: "Technical assistant for code & API docs",
        form: {
            system_prompt:
                "You are a technical documentation assistant. Answer questions about APIs, code, and technical concepts based on the provided documentation. Format code examples with proper markdown. Be precise with technical details and clearly state when something is not covered in the docs.",
            model: "gpt-4o",
            temperature: 0.1,
            similarity_top_k: 8,
            show_citations: true,
            chunking_strategy: "recursive",
            hybrid_search_enabled: true,
            reranker_enabled: false,
            use_hyde: false,
            use_multi_query: true,
        },
    },
    {
        id: "hr-policy",
        label: "HR & Policy",
        emoji: "📋",
        icon: FileText,
        description: "Answer HR questions from handbooks & policies",
        form: {
            system_prompt:
                "You are an HR policy assistant. Provide accurate information about company policies, benefits, procedures, and guidelines. Always cite the relevant policy document. For sensitive matters, remind employees to consult HR directly for personalised guidance.",
            model: "gpt-4o-mini",
            temperature: 0.2,
            similarity_top_k: 5,
            show_citations: true,
            chunking_strategy: "sentence",
            hybrid_search_enabled: true,
            reranker_enabled: false,
            use_hyde: false,
            use_multi_query: false,
        },
    },
    {
        id: "research",
        label: "Research Assistant",
        emoji: "🔬",
        icon: FlaskConical,
        description: "Deep-dive research from papers & reports",
        form: {
            system_prompt:
                "You are a research assistant specialising in academic and technical documents. Provide thorough, evidence-based answers with specific citations. When synthesising from multiple sources, distinguish between different perspectives. Clearly acknowledge limitations and uncertainties in the research.",
            model: "gpt-4o",
            temperature: 0.2,
            similarity_top_k: 10,
            show_citations: true,
            chunking_strategy: "sentence_window",
            hybrid_search_enabled: true,
            reranker_enabled: true,
            use_hyde: true,
            use_multi_query: true,
        },
    },
];

// ── Types ─────────────────────────────────────────────────────────────────────

interface FormErrors {
    name?: string;
    temperature?: string;
    similarity_top_k?: string;
    form?: string;
}

// ── Project Form Modal ────────────────────────────────────────────────────────

function ProjectFormModal({
    open,
    onClose,
    onSaved,
    initial,
}: {
    open: boolean;
    onClose: () => void;
    onSaved: (p: Project) => void;
    initial?: Project | null;
}) {
    const isEdit = !!initial;
    const [form, setForm] = useState<ProjectForm>(DEFAULT_FORM);
    const [errors, setErrors] = useState<FormErrors>({});
    const [saving, setSaving] = useState(false);
    const [showAdvanced, setShowAdvanced] = useState(false);
    const nameRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (open) {
            setForm(
                initial
                    ? {
                          name:                   initial.name,
                          description:            initial.description,
                          system_prompt:          initial.system_prompt,
                          model:                  initial.model,
                          temperature:            initial.temperature,
                          similarity_top_k:       initial.similarity_top_k,
                          show_citations:         initial.show_citations,
                          chunking_strategy:      initial.chunking_strategy,
                          hybrid_search_enabled:  initial.hybrid_search_enabled,
                          reranker_enabled:       initial.reranker_enabled,
                          use_hyde:               initial.use_hyde,
                          use_multi_query:        initial.use_multi_query,
                      }
                    : DEFAULT_FORM,
            );
            setErrors({});
            setShowAdvanced(false);
            setTimeout(() => nameRef.current?.focus(), 80);
        }
    }, [open, initial]);

    const validate = (): boolean => {
        const e: FormErrors = {};
        if (!form.name.trim()) e.name = "Project name is required.";
        if (form.temperature < 0 || form.temperature > 2) e.temperature = "Must be 0–2.";
        if (form.similarity_top_k < 1 || form.similarity_top_k > 20) e.similarity_top_k = "Must be 1–20.";
        setErrors(e);
        return Object.keys(e).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validate()) return;
        setSaving(true);
        try {
            const payload = { ...form, name: form.name.trim() };
            const res = isEdit
                ? await api.patch(`/api/projects/${initial!.id}/`, payload)
                : await api.post("/api/projects/", payload);
            onSaved(res.data);
            toast.success(isEdit ? "Project updated." : "Project created.");
            onClose();
        } catch (err: any) {
            const msg =
                err.response?.data?.name?.[0] ||
                err.response?.data?.detail ||
                "Something went wrong. Please try again.";
            setErrors({ form: msg });
        } finally {
            setSaving(false);
        }
    };

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                >
                    <motion.div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
                    <motion.div
                        className="relative z-10 w-full max-w-lg rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
                        initial={{ y: 40, opacity: 0, scale: 0.98 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: 40, opacity: 0, scale: 0.98 }}
                        transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
                            <div className="flex items-center gap-2.5">
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50">
                                    <Bot size={15} className="text-primary-600" />
                                </div>
                                <h2 className="font-heading text-[15px] font-bold text-slate-900">
                                    {isEdit ? "Edit project" : "New chatbot project"}
                                </h2>
                            </div>
                            <button
                                onClick={onClose}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* Form */}
                        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                            {errors.form && (
                                <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700">
                                    <AlertTriangle size={14} className="shrink-0" />
                                    {errors.form}
                                </div>
                            )}

                            {/* Use-case templates (only shown when creating) */}
                            {!isEdit && (
                                <div>
                                    <p className="text-[12px] font-semibold text-slate-600 mb-2">
                                        Start from a template
                                        <span className="ml-1.5 font-normal text-slate-400">(optional — pre-fills settings)</span>
                                    </p>
                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                        {TEMPLATES.map(t => (
                                            <button
                                                key={t.id}
                                                type="button"
                                                onClick={() => setForm(f => ({ ...f, ...t.form }))}
                                                className="group flex flex-col items-start rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left hover:border-primary-400 hover:bg-primary-50 transition-all"
                                            >
                                                <span className="text-[15px] mb-1">{t.emoji}</span>
                                                <p className="text-[11px] font-semibold text-slate-800 group-hover:text-primary-700 leading-snug">{t.label}</p>
                                                <p className="text-[10px] text-slate-400 leading-snug mt-0.5">{t.description}</p>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Name */}
                            <div>
                                <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                    Project name <span className="text-red-400">*</span>
                                </label>
                                <input
                                    ref={nameRef}
                                    type="text"
                                    value={form.name}
                                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                                    placeholder="e.g. Customer Support Bot"
                                    maxLength={255}
                                    className={`w-full rounded-lg border px-3 py-2.5 text-[14px] text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all ${
                                        errors.name ? "border-red-400 bg-red-50" : "border-slate-200 bg-white"
                                    }`}
                                />
                                {errors.name && <p className="mt-1 text-[12px] text-red-600">{errors.name}</p>}
                            </div>

                            {/* Description */}
                            <div>
                                <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                    Description
                                </label>
                                <textarea
                                    value={form.description}
                                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                                    placeholder="What does this chatbot help with?"
                                    rows={2}
                                    maxLength={1000}
                                    className="w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[14px] text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all"
                                />
                            </div>

                            {/* Model selector */}
                            <div>
                                <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                    Language model
                                </label>
                                <div className="grid grid-cols-3 gap-2">
                                    {MODEL_OPTIONS.map(opt => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setForm(f => ({ ...f, model: opt.value }))}
                                            className={`rounded-lg border px-3 py-2.5 text-left transition-all ${
                                                form.model === opt.value
                                                    ? "border-primary-500 bg-primary-50 text-primary-700"
                                                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                                            }`}
                                        >
                                            <p className="text-[12px] font-semibold">{opt.label}</p>
                                            <p className="text-[10px] text-current opacity-60">{opt.description}</p>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* System Prompt */}
                            <div>
                                <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                    System prompt
                                </label>
                                <textarea
                                    value={form.system_prompt}
                                    onChange={e => setForm(f => ({ ...f, system_prompt: e.target.value }))}
                                    rows={4}
                                    className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] font-mono text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all"
                                />
                            </div>

                            {/* Advanced toggle */}
                            <button
                                type="button"
                                onClick={() => setShowAdvanced(v => !v)}
                                className="flex items-center gap-1.5 text-[12px] font-medium text-slate-500 hover:text-slate-700 transition-colors"
                            >
                                <Settings2 size={13} />
                                {showAdvanced ? "Hide" : "Show"} advanced settings
                                <ChevronRight
                                    size={12}
                                    className={`transition-transform duration-200 ${showAdvanced ? "rotate-90" : ""}`}
                                />
                            </button>

                            <AnimatePresence>
                                {showAdvanced && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: "auto", opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        className="overflow-hidden"
                                    >
                                        <div className="space-y-4 pt-2">
                                            {/* Temperature & top_k */}
                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                                        Temperature{" "}
                                                        <span className="font-normal text-slate-400">(0–2)</span>
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={0} max={2} step={0.05}
                                                        value={form.temperature}
                                                        onChange={e =>
                                                            setForm(f => ({
                                                                ...f,
                                                                temperature: parseFloat(e.target.value) || 0,
                                                            }))
                                                        }
                                                        className={`w-full rounded-lg border px-3 py-2.5 text-[14px] outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all ${
                                                            errors.temperature ? "border-red-400 bg-red-50" : "border-slate-200"
                                                        }`}
                                                    />
                                                    {errors.temperature && (
                                                        <p className="mt-1 text-[11px] text-red-600">{errors.temperature}</p>
                                                    )}
                                                </div>
                                                <div>
                                                    <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                                        Retrieved chunks{" "}
                                                        <span className="font-normal text-slate-400">(1–20)</span>
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={1} max={20} step={1}
                                                        value={form.similarity_top_k}
                                                        onChange={e =>
                                                            setForm(f => ({
                                                                ...f,
                                                                similarity_top_k: parseInt(e.target.value, 10) || 5,
                                                            }))
                                                        }
                                                        className={`w-full rounded-lg border px-3 py-2.5 text-[14px] outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all ${
                                                            errors.similarity_top_k ? "border-red-400 bg-red-50" : "border-slate-200"
                                                        }`}
                                                    />
                                                    {errors.similarity_top_k && (
                                                        <p className="mt-1 text-[11px] text-red-600">{errors.similarity_top_k}</p>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Chunking strategy */}
                                            <div>
                                                <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                                    Chunking strategy
                                                </label>
                                                <div className="grid grid-cols-2 gap-2">
                                                    {CHUNKING_OPTIONS.map(opt => (
                                                        <button
                                                            key={opt.value}
                                                            type="button"
                                                            onClick={() => setForm(f => ({ ...f, chunking_strategy: opt.value }))}
                                                            className={`rounded-lg border px-3 py-2 text-left transition-all ${
                                                                form.chunking_strategy === opt.value
                                                                    ? "border-primary-500 bg-primary-50 text-primary-700"
                                                                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                                                            }`}
                                                        >
                                                            <p className="text-[11px] font-semibold">{opt.label}</p>
                                                            <p className="text-[10px] text-current opacity-60 leading-tight mt-0.5">{opt.description}</p>
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            {/* Toggle switches */}
                                            <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                                                {([
                                                    { key: "show_citations",        label: "Show citations",     desc: "Show source document names below AI answers" },
                                                    { key: "hybrid_search_enabled", label: "Hybrid search",      desc: "Combine vector search with BM25 keyword search" },
                                                    { key: "reranker_enabled",      label: "Reranker",           desc: "Cross-encoder reranking of retrieved chunks" },
                                                    { key: "use_hyde",              label: "HyDE",               desc: "Embed a hypothetical answer instead of the raw query" },
                                                    { key: "use_multi_query",       label: "Multi-query",        desc: "Generate query variants and deduplicate results" },
                                                ] as const).map(({ key, label, desc }) => (
                                                    <div key={key} className="flex items-center justify-between px-3 py-2.5">
                                                        <div>
                                                            <p className="text-[12px] font-semibold text-slate-700">{label}</p>
                                                            <p className="text-[10px] text-slate-400 leading-tight">{desc}</p>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setForm(f => ({ ...f, [key]: !f[key] }))}
                                                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${
                                                                form[key] ? "bg-primary-500" : "bg-slate-200"
                                                            }`}
                                                            role="switch"
                                                            aria-checked={form[key]}
                                                        >
                                                            <span
                                                                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition duration-200 ${
                                                                    form[key] ? "translate-x-4" : "translate-x-0"
                                                                }`}
                                                            />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            {/* Actions */}
                            <div className="flex gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="flex-1 rounded-lg border border-slate-200 bg-white py-2.5 text-[14px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 py-2.5 text-[14px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition-all"
                                >
                                    {saving ? (
                                        <Loader2 size={15} className="animate-spin" />
                                    ) : isEdit ? (
                                        "Save changes"
                                    ) : (
                                        "Create project"
                                    )}
                                </button>
                            </div>
                        </form>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}

// ── Delete Confirm Modal ──────────────────────────────────────────────────────

function DeleteModal({
    project,
    onClose,
    onDeleted,
}: {
    project: Project;
    onClose: () => void;
    onDeleted: (id: number) => void;
}) {
    const [deleting, setDeleting] = useState(false);

    const confirm = async () => {
        setDeleting(true);
        try {
            await api.delete(`/api/projects/${project.id}/`);
            onDeleted(project.id);
            toast.success("Project deleted.");
            onClose();
        } catch {
            toast.error("Failed to delete project.");
            setDeleting(false);
        }
    };

    return (
        <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
        >
            <motion.div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
            <motion.div
                className="relative z-10 w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-slate-200"
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
            >
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-red-50">
                    <AlertTriangle size={20} className="text-red-500" />
                </div>
                <h3 className="mb-1.5 font-heading text-[16px] font-bold text-slate-900">
                    Delete "{project.name}"?
                </h3>
                <p className="mb-6 text-[13px] text-slate-500 leading-relaxed">
                    This will permanently delete the project, all uploaded documents, and the entire chat history.
                    This cannot be undone.
                </p>
                <div className="flex gap-2">
                    <button
                        onClick={onClose}
                        className="flex-1 rounded-lg border border-slate-200 py-2.5 text-[14px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={confirm}
                        disabled={deleting}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 py-2.5 text-[14px] font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors"
                    >
                        {deleting ? <Loader2 size={14} className="animate-spin" /> : "Delete project"}
                    </button>
                </div>
            </motion.div>
        </motion.div>
    );
}

// ── Project Card ──────────────────────────────────────────────────────────────

function ProjectCard({
    project,
    onEdit,
    onDelete,
    onClick,
}: {
    project: Project;
    onEdit: (p: Project) => void;
    onDelete: (p: Project) => void;
    onClick: (p: Project) => void;
}) {
    const hasReadyDocs = project.ready_document_count > 0;
    const hasProcessingDocs =
        project.document_count > project.ready_document_count && project.document_count > 0;

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97 }}
            whileHover={{ y: -2 }}
            transition={{ type: "spring", stiffness: 400, damping: 35 }}
            className="group relative flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-200 cursor-pointer overflow-hidden"
            onClick={() => onClick(project)}
        >
            <div className="h-1 w-full bg-gradient-to-r from-primary-400 to-primary-600" />

            <div className="flex flex-1 flex-col p-5">
                {/* Header */}
                <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 border border-primary-100">
                            <Bot size={18} className="text-primary-600" />
                        </div>
                        <div className="min-w-0">
                            <h3 className="font-heading text-[15px] font-bold text-slate-900 truncate">
                                {project.name}
                            </h3>
                            <p className="text-[11px] text-slate-400 mt-0.5">{project.model}</p>
                        </div>
                    </div>

                    <div
                        className="flex shrink-0 items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={e => e.stopPropagation()}
                    >
                        <button
                            onClick={() => onEdit(project)}
                            title="Edit project"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                        >
                            <Pencil size={13} />
                        </button>
                        <button
                            onClick={() => onDelete(project)}
                            title="Delete project"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                        >
                            <Trash2 size={13} />
                        </button>
                    </div>
                </div>

                {/* Description */}
                {project.description ? (
                    <p className="text-[13px] text-slate-500 leading-relaxed mb-4 line-clamp-2">
                        {project.description}
                    </p>
                ) : (
                    <p className="text-[13px] italic text-slate-300 mb-4">No description</p>
                )}

                {/* Stats */}
                <div className="mt-auto flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                        <FileText size={12} className="text-slate-400" />
                        <span className="text-[12px] text-slate-500">
                            {project.ready_document_count}/{project.document_count} docs
                        </span>
                    </div>
                    <div className="h-3 w-px bg-slate-200" />
                    <div className="flex items-center gap-1.5">
                        <MessageSquare size={12} className="text-slate-400" />
                        <span className="text-[12px] text-slate-500">
                            {project.session_count}{" "}
                            {project.session_count === 1 ? "session" : "sessions"}
                        </span>
                    </div>
                </div>

                {/* Status + open arrow */}
                <div className="mt-3 flex items-center justify-between">
                    <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            hasReadyDocs
                                ? "bg-green-50 text-green-700"
                                : hasProcessingDocs
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-100 text-slate-500"
                        }`}
                    >
                        <span
                            className={`inline-block h-1.5 w-1.5 rounded-full ${
                                hasReadyDocs
                                    ? "bg-green-500"
                                    : hasProcessingDocs
                                    ? "bg-amber-500 animate-pulse"
                                    : "bg-slate-400"
                            }`}
                        />
                        {hasReadyDocs
                            ? "Knowledge base ready"
                            : hasProcessingDocs
                            ? "Processing documents…"
                            : "No documents yet"}
                    </span>

                    <ChevronRight
                        size={14}
                        className="text-slate-300 group-hover:text-primary-500 transition-colors"
                    />
                </div>
            </div>
        </motion.div>
    );
}

// ── Empty State ───────────────────────────────────────────────────────────────

function EmptyState({ onNew }: { onNew: () => void }) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center py-24 text-center"
        >
            <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-primary-50 border border-primary-100">
                <Sparkles size={32} className="text-primary-500" />
            </div>
            <h3 className="font-heading text-[20px] font-bold text-slate-900 mb-2">
                Build your first RAG chatbot
            </h3>
            <p className="text-[14px] text-slate-500 max-w-xs leading-relaxed mb-8">
                Create a project, upload your documents, and start chatting with your data in minutes.
            </p>
            <button
                onClick={onNew}
                className="flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-[14px] font-semibold text-white hover:bg-slate-800 transition-colors shadow-sm"
            >
                <Plus size={16} />
                New project
            </button>
        </motion.div>
    );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ProjectsPage() {
    const { status } = useSession();
    const router = useRouter();

    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");

    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<Project | null>(null);
    const [deleting, setDeleting] = useState<Project | null>(null);

    useEffect(() => {
        if (status === "unauthenticated") router.replace("/login");
    }, [status, router]);

    const fetchProjects = useCallback(async () => {
        try {
            const res = await api.get("/api/projects/");
            setProjects(res.data);
        } catch {
            toast.error("Failed to load projects.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (status === "authenticated") fetchProjects();
    }, [status, fetchProjects]);

    const openNew = () => {
        setEditing(null);
        setFormOpen(true);
    };

    const handleSaved = (p: Project) => {
        setProjects(prev => {
            const exists = prev.find(x => x.id === p.id);
            return exists ? prev.map(x => (x.id === p.id ? p : x)) : [p, ...prev];
        });
    };

    const filtered = search.trim()
        ? projects.filter(
              p =>
                  p.name.toLowerCase().includes(search.toLowerCase()) ||
                  p.description.toLowerCase().includes(search.toLowerCase()),
          )
        : projects;

    if (status === "loading" || loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#F7F6F1]">
                <Loader2 size={24} className="animate-spin text-slate-400" />
            </div>
        );
    }

    if (status !== "authenticated") return null;

    return (
        <div className="flex min-h-screen bg-[#F7F6F1]">
            <Sidebar />

            <main className="flex-1 p-6 pb-24 md:p-8 md:pb-8">
                {/* Page header */}
                <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <Cpu size={14} className="text-slate-400" />
                            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
                                RAG Chatbots
                            </p>
                        </div>
                        <h1 className="font-heading text-[24px] font-bold text-slate-900">Projects</h1>
                    </div>

                    <div className="flex items-center gap-3">
                        {/* Search */}
                        <div className="relative">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Search projects…"
                                className="w-48 rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-8 text-[13px] text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-400 transition-all"
                            />
                            {search && (
                                <button
                                    onClick={() => setSearch("")}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                >
                                    <X size={12} />
                                </button>
                            )}
                        </div>

                        <button
                            onClick={openNew}
                            className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-[13px] font-semibold text-white hover:bg-slate-800 transition-colors shadow-sm"
                        >
                            <Plus size={14} />
                            New project
                        </button>
                    </div>
                </div>

                {/* Content */}
                {filtered.length === 0 && !search ? (
                    <EmptyState onNew={openNew} />
                ) : filtered.length === 0 ? (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="py-16 text-center"
                    >
                        <p className="text-[14px] text-slate-500">No projects match "{search}".</p>
                    </motion.div>
                ) : (
                    <motion.div layout className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        <AnimatePresence mode="popLayout">
                            {filtered.map(p => (
                                <ProjectCard
                                    key={p.id}
                                    project={p}
                                    onEdit={p => {
                                        setEditing(p);
                                        setFormOpen(true);
                                    }}
                                    onDelete={setDeleting}
                                    onClick={p => router.push(`/projects/${p.id}`)}
                                />
                            ))}
                        </AnimatePresence>
                    </motion.div>
                )}
            </main>

            {/* Modals */}
            <ProjectFormModal
                open={formOpen}
                onClose={() => setFormOpen(false)}
                onSaved={handleSaved}
                initial={editing}
            />

            <AnimatePresence>
                {deleting && (
                    <DeleteModal
                        project={deleting}
                        onClose={() => setDeleting(null)}
                        onDeleted={id => setProjects(prev => prev.filter(x => x.id !== id))}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
