"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import {
    Loader2, Save, AlertTriangle, Zap, Star, Building2,
    CreditCard, Trash2, Check,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import Sidebar from "@/components/Sidebar";
import { useWorkspace } from "@/lib/workspace-context";
import { api } from "@/services/api";

// ── Helpers ───────────────────────────────────────────────────────────────────

const SEAT_LIMITS: Record<string, number | null> = { free: 1, pro: 5, business: null };

const PLAN_META: Record<string, { label: string; color: string; icon: React.ReactNode; description: string }> = {
    free: {
        label: "Free",
        color: "bg-slate-100 text-slate-700 border-slate-200",
        icon: <Zap size={13} />,
        description: "Up to 3 projects, 1 seat, community support.",
    },
    pro: {
        label: "Pro",
        color: "bg-primary-50 text-primary-700 border-primary-200",
        icon: <Star size={13} />,
        description: "Unlimited projects, up to 5 seats, priority support.",
    },
    business: {
        label: "Business",
        color: "bg-violet-50 text-violet-700 border-violet-200",
        icon: <Building2 size={13} />,
        description: "Unlimited everything, dedicated support, SLA.",
    },
};

// ── Delete Workspace Modal ────────────────────────────────────────────────────

function DeleteWorkspaceModal({
    workspaceName,
    onClose,
    onDeleted,
    wsId,
}: {
    workspaceName: string;
    onClose: () => void;
    onDeleted: () => void;
    wsId: number;
}) {
    const [confirmText, setConfirmText] = useState("");
    const [deleting, setDeleting] = useState(false);

    const handleDelete = async () => {
        setDeleting(true);
        try {
            await api.delete(`/api/workspaces/${wsId}/`);
            toast.success("Organization deleted.");
            onDeleted();
        } catch (err: any) {
            toast.error(err.response?.data?.detail ?? "Failed to delete.");
            setDeleting(false);
        }
    };

    return (
        <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        >
            <motion.div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
            <motion.div
                className="relative z-10 w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6"
                initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
            >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-red-50">
                    <Trash2 size={18} className="text-red-500" />
                </div>
                <h3 className="font-heading text-[16px] font-bold text-slate-900 mb-1.5">Delete organization</h3>
                <p className="text-[13px] text-slate-500 mb-5 leading-relaxed">
                    This will permanently delete <span className="font-semibold text-slate-800">{workspaceName}</span>,
                    all projects, documents, and chat history. This cannot be undone.
                </p>
                <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                    Type <span className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-800">{workspaceName}</span> to confirm
                </label>
                <input
                    type="text"
                    value={confirmText}
                    onChange={e => setConfirmText(e.target.value)}
                    placeholder={workspaceName}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-[14px] text-slate-900 outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-400 mb-5 transition-all"
                />
                <div className="flex gap-2">
                    <button onClick={onClose} className="flex-1 rounded-lg border border-slate-200 py-2.5 text-[14px] font-medium text-slate-600 hover:bg-slate-50 transition-colors">
                        Cancel
                    </button>
                    <button
                        onClick={handleDelete}
                        disabled={confirmText !== workspaceName || deleting}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 py-2.5 text-[14px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
                    >
                        {deleting ? <Loader2 size={14} className="animate-spin" /> : "Delete organization"}
                    </button>
                </div>
            </motion.div>
        </motion.div>
    );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function WorkspaceSettingsPage() {
    const { status } = useSession();
    const router = useRouter();
    const { workspace, role, canEdit, isLoading: wsLoading, refresh: refreshWs } = useWorkspace();

    const [name, setName] = useState("");
    const [saving, setSaving] = useState(false);
    const [nameSaved, setNameSaved] = useState(false);
    const [openingPortal, setOpeningPortal] = useState(false);
    const [showDelete, setShowDelete] = useState(false);

    useEffect(() => {
        if (status === "unauthenticated") router.replace("/login");
    }, [status, router]);

    useEffect(() => {
        if (workspace) setName(workspace.name);
    }, [workspace]);

    const handleRename = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!workspace?.id || !name.trim()) return;
        setSaving(true);
        try {
            await api.patch(`/api/workspaces/${workspace.id}/`, { name: name.trim() });
            await refreshWs();
            setNameSaved(true);
            toast.success("Name updated.");
            setTimeout(() => setNameSaved(false), 2000);
        } catch (err: any) {
            toast.error(err.response?.data?.detail ?? "Failed to update name.");
        } finally {
            setSaving(false);
        }
    };

    const handleBillingPortal = async () => {
        setOpeningPortal(true);
        try {
            const res = await api.post<{ url: string }>("/api/billing/portal/");
            window.location.href = res.data.url;
        } catch (err: any) {
            toast.error(err.response?.data?.detail ?? "Could not open billing portal.");
            setOpeningPortal(false);
        }
    };

    if (status === "loading" || wsLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#F7F6F1]">
                <Loader2 size={24} className="animate-spin text-slate-400" />
            </div>
        );
    }
    if (status !== "authenticated") return null;

    const isOwner = role === "owner";
    const plan = workspace?.plan ?? "free";
    const planMeta = PLAN_META[plan] ?? PLAN_META.free;
    const seatLimit = SEAT_LIMITS[plan];
    const memberCount = workspace?.member_count ?? 0;
    const nameChanged = name.trim() !== (workspace?.name ?? "");

    return (
        <div className="flex min-h-screen bg-[#F7F6F1]">
            <Sidebar />
            <main className="flex-1 p-8 pb-24 md:pb-8 min-w-0 max-w-2xl">

                <h1 className="text-2xl font-heading font-bold text-slate-900 mb-6">Settings</h1>

                {/* General */}
                <section className="mb-5 rounded-2xl border border-slate-200 bg-white shadow-sm p-6">
                    <h2 className="text-[13px] font-bold text-slate-900 mb-4">General</h2>
                    <form onSubmit={handleRename}>
                        <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                            Organization name
                        </label>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                maxLength={255}
                                disabled={!canEdit}
                                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[14px] text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 disabled:opacity-50 transition-all"
                            />
                            {canEdit && (
                                <button
                                    type="submit"
                                    disabled={saving || !nameChanged}
                                    className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap"
                                >
                                    {saving ? (
                                        <Loader2 size={13} className="animate-spin" />
                                    ) : nameSaved ? (
                                        <Check size={13} className="text-emerald-400" />
                                    ) : (
                                        <Save size={13} />
                                    )}
                                    {nameSaved ? "Saved" : "Save"}
                                </button>
                            )}
                        </div>
                    </form>
                </section>

                {/* Plan & Billing */}
                <section className="mb-5 rounded-2xl border border-slate-200 bg-white shadow-sm p-6">
                    <h2 className="text-[13px] font-bold text-slate-900 mb-4">Plan &amp; Billing</h2>

                    <div className="flex items-start gap-4 mb-5 flex-wrap">
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold shrink-0 ${planMeta.color}`}>
                            {planMeta.icon}
                            {planMeta.label}
                        </span>
                        <div className="min-w-0">
                            <p className="text-[13px] text-slate-600 leading-relaxed">{planMeta.description}</p>
                            <p className="text-[12px] text-slate-400 mt-1">
                                {seatLimit !== null
                                    ? `${memberCount} / ${seatLimit} seat${seatLimit !== 1 ? "s" : ""} used`
                                    : `${memberCount} member${memberCount !== 1 ? "s" : ""} (unlimited)`}
                            </p>
                        </div>
                    </div>

                    {isOwner && (
                        plan === "free" ? (
                            <Link
                                href="/pricing"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-primary-700 transition-colors"
                            >
                                <Zap size={13} /> Upgrade to Pro — $29/mo
                            </Link>
                        ) : (
                            <button
                                onClick={handleBillingPortal}
                                disabled={openingPortal}
                                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
                            >
                                {openingPortal ? <Loader2 size={13} className="animate-spin" /> : <CreditCard size={13} />}
                                Manage Billing
                            </button>
                        )
                    )}
                </section>

                {/* Danger Zone — owner only */}
                {isOwner && (
                    <section className="rounded-2xl border border-red-200 bg-white shadow-sm p-6">
                        <h2 className="text-[13px] font-bold text-red-700 mb-1">Danger Zone</h2>
                        <p className="text-[12px] text-slate-500 mb-4 leading-relaxed">
                            This is permanent and cannot be undone.
                            All projects, documents, and chat history will be permanently lost.
                        </p>
                        {memberCount > 1 && (
                            <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-700">
                                <AlertTriangle size={13} className="shrink-0" />
                                Remove all other members before deleting.
                            </div>
                        )}
                        <button
                            onClick={() => setShowDelete(true)}
                            disabled={memberCount > 1}
                            className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2.5 text-[13px] font-semibold text-red-600 hover:bg-red-50 hover:border-red-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                            <Trash2 size={13} /> Delete organization
                        </button>
                    </section>
                )}

            </main>

            <AnimatePresence>
                {showDelete && workspace && (
                    <DeleteWorkspaceModal
                        workspaceName={workspace.name}
                        wsId={workspace.id}
                        onClose={() => setShowDelete(false)}
                        onDeleted={() => router.replace("/dashboard")}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
