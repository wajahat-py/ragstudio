"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import {
    Bot, FileText, MessageSquare, Loader2, Plus,
    FolderKanban, Zap, Star, Building2, ChevronRight, ArrowRight,
} from "lucide-react";
import Sidebar from "@/components/Sidebar";
import { useWorkspace } from "@/lib/workspace-context";
import { api } from "@/services/api";
import type { Project } from "@/types/project";

const PLAN_CONFIG: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
    free:     { label: "Free",     cls: "bg-slate-100 text-slate-600 border border-slate-200",              icon: <Zap size={11} /> },
    pro:      { label: "Pro",      cls: "bg-primary-50 text-primary-700 border border-primary-200",         icon: <Star size={11} /> },
    business: { label: "Business", cls: "bg-violet-50 text-violet-700 border border-violet-200",            icon: <Building2 size={11} /> },
};

function StatCard({
    label, value, sub, icon: Icon, loading,
    iconCls = "text-slate-600", bgCls = "bg-slate-100",
}: {
    label: string; value: string | number; sub?: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    iconCls?: string; bgCls?: string; loading: boolean;
}) {
    return (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">{label}</span>
                <div className={`flex h-7 w-7 items-center justify-center rounded-md ${bgCls}`}>
                    <Icon size={13} className={iconCls} />
                </div>
            </div>
            {loading ? (
                <div className="h-7 w-20 rounded bg-slate-100 animate-pulse" />
            ) : (
                <>
                    <p className="font-heading text-2xl font-bold text-slate-900">{value}</p>
                    {sub && <p className="text-[11px] text-slate-400 mt-0.5">{sub}</p>}
                </>
            )}
        </div>
    );
}

export default function DashboardPage() {
    const { status } = useSession();
    const router = useRouter();
    const { workspace, isLoading: wsLoading } = useWorkspace();
    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => { if (status === "unauthenticated") router.replace("/login"); }, [status, router]);

    useEffect(() => {
        if (status !== "authenticated") return;
        api.get<Project[]>("/api/projects/")
            .then(r => setProjects(r.data))
            .catch(() => {})
            .finally(() => setLoading(false));
    }, [status]);

    if (status === "loading" || wsLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[#F7F6F1]">
                <Loader2 size={20} className="animate-spin text-slate-400" />
            </div>
        );
    }
    if (status !== "authenticated") return null;

    const totalDocs     = projects.reduce((s, p) => s + p.document_count, 0);
    const readyDocs     = projects.reduce((s, p) => s + p.ready_document_count, 0);
    const totalSessions = projects.reduce((s, p) => s + p.session_count, 0);
    const recentProjects = projects.slice(0, 5);
    const plan = workspace?.plan ?? "free";
    const planCfg = PLAN_CONFIG[plan] ?? PLAN_CONFIG.free;

    return (
        <div className="flex min-h-screen bg-[#F7F6F1]">
            <Sidebar />
            <main className="flex-1 min-w-0 p-6 md:p-8 pb-24 md:pb-8">

                {/* Header */}
                <div className="mb-7 flex items-start justify-between gap-4 flex-wrap">
                    <div>
                        <h1 className="font-heading text-xl font-bold text-slate-900">Dashboard</h1>
                        <p className="mt-0.5 text-[13px] text-slate-500">
                            {workspace ? workspace.name : "Overview"}
                        </p>
                    </div>
                    <Link href="/projects" className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-semibold px-4 py-2 rounded-md transition-colors">
                        <Plus size={13} /> New project
                    </Link>
                </div>

                {/* Plan badge */}
                {workspace && (
                    <div className="mb-6 flex items-center gap-3 flex-wrap">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${planCfg.cls}`}>
                            {planCfg.icon} {planCfg.label} plan
                        </span>
                        {plan === "free" && (
                            <Link href="/pricing" className="text-[12px] font-medium text-primary-600 hover:text-primary-700 transition-colors inline-flex items-center gap-0.5">
                                Upgrade <ArrowRight size={11} />
                            </Link>
                        )}
                    </div>
                )}

                {/* Stats */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
                    <StatCard label="Projects" value={projects.length} icon={FolderKanban} iconCls="text-primary-600" bgCls="bg-primary-50" loading={loading} />
                    <StatCard label="Documents" value={`${readyDocs} / ${totalDocs}`} sub="ready · total" icon={FileText} iconCls="text-emerald-700" bgCls="bg-emerald-50" loading={loading} />
                    <StatCard label="Chat sessions" value={totalSessions} icon={MessageSquare} iconCls="text-violet-600" bgCls="bg-violet-50" loading={loading} />
                </div>

                {/* Recent projects */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                        <h2 className="font-heading text-[14px] font-bold text-slate-900">Recent projects</h2>
                        <Link href="/projects" className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-primary-600 hover:text-primary-700 transition-colors">
                            View all <ChevronRight size={12} />
                        </Link>
                    </div>

                    {loading ? (
                        <div className="divide-y divide-slate-100">
                            {[0, 1, 2].map(i => (
                                <div key={i} className="flex items-center gap-3 px-5 py-3.5 animate-pulse">
                                    <div className="h-8 w-8 rounded-lg bg-slate-100 shrink-0" />
                                    <div className="flex-1 space-y-1.5">
                                        <div className="h-3 w-36 rounded bg-slate-100" />
                                        <div className="h-2.5 w-24 rounded bg-slate-100" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : recentProjects.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-14 text-center px-6">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 mb-3">
                                <Bot size={20} className="text-slate-400" />
                            </div>
                            <p className="text-[14px] font-semibold text-slate-700 mb-1">No projects yet</p>
                            <p className="text-[12px] text-slate-400 mb-5 max-w-[200px]">Create your first AI chatbot project to get started.</p>
                            <Link href="/projects" className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-semibold px-4 py-2 rounded-md transition-colors">
                                <Plus size={13} /> New project
                            </Link>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {recentProjects.map(p => (
                                <Link key={p.id} href={`/projects/${p.id}`}
                                    className="flex items-center gap-3.5 px-5 py-3.5 hover:bg-slate-50 transition-colors group">
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 border border-primary-100">
                                        <Bot size={14} className="text-primary-600" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[13px] font-semibold text-slate-900 truncate">{p.name}</p>
                                        <p className="text-[11px] text-slate-400">
                                            {p.ready_document_count} docs · {p.session_count} sessions
                                        </p>
                                    </div>
                                    <ChevronRight size={13} className="text-slate-300 group-hover:text-slate-500 transition-colors shrink-0" />
                                </Link>
                            ))}
                        </div>
                    )}
                </div>

            </main>
        </div>
    );
}
