"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import {
    Users, Loader2, Mail, X, Trash2, AlertTriangle,
    Crown, ShieldCheck, Eye, UserCheck, Clock, Send,
    ArrowLeftRight,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "@/components/Sidebar";
import { useWorkspace } from "@/lib/workspace-context";
import { api } from "@/services/api";
import type { Membership, Invitation, WorkspaceRole } from "@/types/workspace";

// ── Helpers ───────────────────────────────────────────────────────────────────

const SEAT_LIMITS: Record<string, number | null> = { free: 1, pro: 5, business: null };

const ROLE_LABELS: Record<WorkspaceRole, string> = {
    owner: "Owner", admin: "Admin", member: "Member", viewer: "Viewer",
};
const ROLE_COLORS: Record<WorkspaceRole, string> = {
    owner:  "bg-amber-50 text-amber-700 border-amber-200",
    admin:  "bg-primary-50 text-primary-700 border-primary-200",
    member: "bg-slate-100 text-slate-600 border-slate-200",
    viewer: "bg-slate-50 text-slate-500 border-slate-200",
};
const ROLE_ICONS: Record<WorkspaceRole, React.ReactNode> = {
    owner:  <Crown size={10} />,
    admin:  <ShieldCheck size={10} />,
    member: <UserCheck size={10} />,
    viewer: <Eye size={10} />,
};

function RoleBadge({ role }: { role: WorkspaceRole }) {
    return (
        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${ROLE_COLORS[role]}`}>
            {ROLE_ICONS[role]}
            {ROLE_LABELS[role]}
        </span>
    );
}

function getInitials(name: string): string {
    return name.split(" ").filter(Boolean).map(n => n[0]).join("").toUpperCase().slice(0, 2) || "?";
}

function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Transfer Ownership Modal ──────────────────────────────────────────────────

function TransferOwnershipModal({
    members,
    onClose,
    onTransferred,
    wsId,
}: {
    members: Membership[];
    onClose: () => void;
    onTransferred: () => void;
    wsId: number;
}) {
    const otherMembers = members.filter(m => m.role !== "owner");
    const [targetId, setTargetId] = useState<number | "">("");
    const [transferring, setTransferring] = useState(false);

    const confirm = async () => {
        if (!targetId) return;
        setTransferring(true);
        try {
            await api.post(`/api/workspaces/${wsId}/transfer-ownership/`, {
                new_owner_membership_id: targetId,
            });
            toast.success("Ownership transferred.");
            onTransferred();
            onClose();
        } catch (err: any) {
            toast.error(err.response?.data?.detail ?? "Transfer failed.");
            setTransferring(false);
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
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-amber-50">
                    <ArrowLeftRight size={18} className="text-amber-600" />
                </div>
                <h3 className="font-heading text-[16px] font-bold text-slate-900 mb-1.5">Transfer ownership</h3>
                <p className="text-[13px] text-slate-500 mb-5 leading-relaxed">
                    You will be downgraded to Admin. This cannot be undone without the new owner.
                </p>

                <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">New owner</label>
                <select
                    value={targetId}
                    onChange={e => setTargetId(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[14px] text-slate-900 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 mb-5"
                >
                    <option value="">Select a member…</option>
                    {otherMembers.map(m => (
                        <option key={m.id} value={m.id}>
                            {m.user.full_name || m.user.email} — {ROLE_LABELS[m.role]}
                        </option>
                    ))}
                </select>

                <div className="flex gap-2">
                    <button onClick={onClose} className="flex-1 rounded-lg border border-slate-200 py-2.5 text-[14px] font-medium text-slate-600 hover:bg-slate-50 transition-colors">
                        Cancel
                    </button>
                    <button
                        onClick={confirm}
                        disabled={!targetId || transferring}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 py-2.5 text-[14px] font-semibold text-white hover:bg-amber-600 disabled:opacity-50 transition-colors"
                    >
                        {transferring ? <Loader2 size={14} className="animate-spin" /> : "Transfer ownership"}
                    </button>
                </div>
            </motion.div>
        </motion.div>
    );
}

// ── Remove / Leave Confirmation Modal ─────────────────────────────────────────

function RemoveMemberModal({
    membership,
    isSelf,
    onClose,
    onRemoved,
    wsId,
}: {
    membership: Membership;
    isSelf: boolean;
    onClose: () => void;
    onRemoved: (id: number) => void;
    wsId: number;
}) {
    const [removing, setRemoving] = useState(false);

    const confirm = async () => {
        setRemoving(true);
        try {
            await api.delete(`/api/workspaces/${wsId}/members/${membership.id}/`);
            onRemoved(membership.id);
            toast.success(isSelf ? "You have left the team." : `${membership.user.full_name || membership.user.email} removed.`);
            onClose();
        } catch (err: any) {
            toast.error(err.response?.data?.detail ?? "Action failed.");
            setRemoving(false);
        }
    };

    const name = membership.user.full_name || membership.user.email;

    return (
        <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        >
            <motion.div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
            <motion.div
                className="relative z-10 w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl p-6"
                initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
            >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-red-50">
                    <AlertTriangle size={18} className="text-red-500" />
                </div>
                <h3 className="font-heading text-[16px] font-bold text-slate-900 mb-1.5">
                    {isSelf ? "Leave team?" : `Remove ${name}?`}
                </h3>
                <p className="text-[13px] text-slate-500 mb-6 leading-relaxed">
                    {isSelf
                        ? "You will lose access to this team and all its projects."
                        : `${name} will immediately lose access to this team.`}
                </p>
                <div className="flex gap-2">
                    <button onClick={onClose} className="flex-1 rounded-lg border border-slate-200 py-2.5 text-[14px] font-medium text-slate-600 hover:bg-slate-50 transition-colors">
                        Cancel
                    </button>
                    <button
                        onClick={confirm}
                        disabled={removing}
                        className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 py-2.5 text-[14px] font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors"
                    >
                        {removing ? <Loader2 size={14} className="animate-spin" /> : isSelf ? "Leave" : "Remove"}
                    </button>
                </div>
            </motion.div>
        </motion.div>
    );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function TeamPage() {
    const { status, data: session } = useSession();
    const router = useRouter();
    const { workspace, role, canInvite, isLoading: wsLoading, refresh: refreshWs } = useWorkspace();

    const [members, setMembers] = useState<Membership[]>([]);
    const [invitations, setInvitations] = useState<Invitation[]>([]);
    const [loading, setLoading] = useState(true);

    const [inviteEmail, setInviteEmail] = useState("");
    const [inviteRole, setInviteRole] = useState<"admin" | "member" | "viewer">("member");
    const [inviting, setInviting] = useState(false);

    const [showTransfer, setShowTransfer] = useState(false);
    const [removingMembership, setRemovingMembership] = useState<Membership | null>(null);
    const [changingRoleId, setChangingRoleId] = useState<number | null>(null);
    const [revokingId, setRevokingId] = useState<number | null>(null);

    useEffect(() => {
        if (status === "unauthenticated") router.replace("/login");
    }, [status, router]);

    const loadData = useCallback(async () => {
        if (!workspace?.id) return;
        setLoading(true);
        try {
            const [membersRes, invRes] = await Promise.allSettled([
                api.get<Membership[]>(`/api/workspaces/${workspace.id}/members/`),
                canInvite
                    ? api.get<Invitation[]>(`/api/workspaces/${workspace.id}/invitations/`)
                    : Promise.resolve({ data: [] as Invitation[] }),
            ]);
            if (membersRes.status === "fulfilled") setMembers(membersRes.value.data);
            if (invRes.status === "fulfilled") setInvitations((invRes.value as { data: Invitation[] }).data ?? []);
        } finally {
            setLoading(false);
        }
    }, [workspace?.id, canInvite]);

    useEffect(() => {
        if (status === "authenticated" && !wsLoading) void loadData();
    }, [status, wsLoading, loadData]);

    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!workspace?.id || !inviteEmail.trim()) return;
        setInviting(true);
        try {
            const res = await api.post<Invitation>(`/api/workspaces/${workspace.id}/invitations/`, {
                email: inviteEmail.trim(),
                role: inviteRole,
            });
            setInvitations(prev => [res.data, ...prev]);
            setInviteEmail("");
            toast.success(`Invitation sent to ${inviteEmail.trim()}.`);
        } catch (err: any) {
            toast.error(err.response?.data?.detail ?? "Failed to send invitation.");
        } finally {
            setInviting(false);
        }
    };

    const handleRevokeInvite = async (id: number) => {
        if (!workspace?.id) return;
        setRevokingId(id);
        try {
            await api.delete(`/api/workspaces/${workspace.id}/invitations/${id}/`);
            setInvitations(prev => prev.filter(inv => inv.id !== id));
            toast.success("Invitation revoked.");
        } catch {
            toast.error("Failed to revoke invitation.");
        } finally {
            setRevokingId(null);
        }
    };

    const handleRoleChange = async (membershipId: number, newRole: string) => {
        if (!workspace?.id) return;
        setChangingRoleId(membershipId);
        try {
            const res = await api.patch<Membership>(`/api/workspaces/${workspace.id}/members/${membershipId}/`, { role: newRole });
            setMembers(prev => prev.map(m => m.id === membershipId ? res.data : m));
            toast.success("Role updated.");
        } catch (err: any) {
            toast.error(err.response?.data?.detail ?? "Failed to update role.");
        } finally {
            setChangingRoleId(null);
        }
    };

    const handleMemberRemoved = (membershipId: number) => {
        const removed = members.find(m => m.id === membershipId);
        setMembers(prev => prev.filter(m => m.id !== membershipId));
        void refreshWs();
        if (removed && removed.user.email === session?.user?.email) {
            router.replace("/dashboard");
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

    const myEmail = session?.user?.email ?? "";
    const isOwner = role === "owner";
    const plan = workspace?.plan ?? "free";
    const seatLimit = SEAT_LIMITS[plan];
    const pendingCount = invitations.filter(i => i.is_pending).length;
    const seatUsed = members.length + pendingCount;
    const atLimit = seatLimit !== null && seatUsed >= seatLimit;
    const assignableRoles: Array<"admin" | "member" | "viewer"> =
        isOwner ? ["admin", "member", "viewer"] : ["member", "viewer"];

    return (
        <div className="flex min-h-screen bg-[#F7F6F1]">
            <Sidebar />
            <main className="flex-1 p-8 pb-24 md:pb-8 min-w-0 max-w-3xl">

                {/* Header */}
                <div className="mb-6 flex items-center justify-between gap-4 flex-wrap">
                    <div>
                        <h1 className="text-2xl font-heading font-bold text-slate-900">Team</h1>
                        {workspace && (
                            <p className="mt-1 text-sm text-slate-500">
                                {seatLimit !== null
                                    ? `${members.length} of ${seatLimit} seat${seatLimit !== 1 ? "s" : ""} used`
                                    : `${members.length} member${members.length !== 1 ? "s" : ""}`}
                                {" · "}{workspace.plan.charAt(0).toUpperCase() + workspace.plan.slice(1)} plan
                            </p>
                        )}
                    </div>
                    {isOwner && members.length > 1 && (
                        <button
                            onClick={() => setShowTransfer(true)}
                            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[12px] font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                            <ArrowLeftRight size={13} /> Transfer ownership
                        </button>
                    )}
                </div>

                {/* Invite form */}
                {canInvite && (
                    <div className="mb-6 rounded-2xl border border-slate-200 bg-white shadow-sm p-5">
                        <h2 className="text-[13px] font-bold text-slate-900 mb-4 flex items-center gap-2">
                            <Send size={14} className="text-primary-500" /> Invite a member
                        </h2>

                        {atLimit && (
                            <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-700">
                                <AlertTriangle size={13} className="shrink-0" />
                                Seat limit reached for the {plan} plan.{" "}
                                <a href="/pricing" className="underline font-semibold hover:no-underline">Upgrade to invite more.</a>
                            </div>
                        )}

                        <form onSubmit={handleInvite} className="flex gap-2 flex-wrap sm:flex-nowrap">
                            <div className="relative flex-1 min-w-[180px]">
                                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="email"
                                    value={inviteEmail}
                                    onChange={e => setInviteEmail(e.target.value)}
                                    placeholder="colleague@company.com"
                                    required
                                    disabled={atLimit}
                                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2.5 text-[13px] text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 disabled:opacity-50 transition-all"
                                />
                            </div>
                            <select
                                value={inviteRole}
                                onChange={e => setInviteRole(e.target.value as typeof inviteRole)}
                                disabled={atLimit}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[13px] text-slate-700 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 disabled:opacity-50"
                            >
                                {assignableRoles.map(r => (
                                    <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                                ))}
                            </select>
                            <button
                                type="submit"
                                disabled={inviting || atLimit}
                                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                            >
                                {inviting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                                {inviting ? "Sending…" : "Send invite"}
                            </button>
                        </form>
                    </div>
                )}

                {/* Members list */}
                <div className="mb-6 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
                        <Users size={14} className="text-slate-400" />
                        <h2 className="text-[13px] font-bold text-slate-900">Members</h2>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">
                            {members.length}
                        </span>
                    </div>

                    {loading ? (
                        <div className="divide-y divide-slate-100">
                            {[0, 1, 2].map(i => (
                                <div key={i} className="flex items-center gap-3 px-5 py-3.5 animate-pulse">
                                    <div className="h-8 w-8 rounded-full bg-slate-100 shrink-0" />
                                    <div className="flex-1 space-y-1.5">
                                        <div className="h-3 w-28 rounded bg-slate-100" />
                                        <div className="h-2.5 w-40 rounded bg-slate-100" />
                                    </div>
                                    <div className="h-6 w-16 rounded-full bg-slate-100" />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {members.map(m => {
                                const isSelf = m.user.email === myEmail;
                                const canChangeThisRole =
                                    (isOwner || role === "admin") && !isSelf && m.role !== "owner";
                                const canRemove =
                                    isSelf
                                        ? m.role !== "owner"
                                        : (isOwner || role === "admin") && m.role !== "owner";

                                return (
                                    <div key={m.id} className="flex items-center gap-3 px-5 py-3.5">
                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-600">
                                            {getInitials(m.user.full_name || m.user.email)}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                                <p className="text-[13px] font-semibold text-slate-900 truncate">
                                                    {m.user.full_name || m.user.email}
                                                </p>
                                                {isSelf && (
                                                    <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                                        You
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-[11px] text-slate-400 truncate">{m.user.email}</p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {canChangeThisRole ? (
                                                changingRoleId === m.id ? (
                                                    <Loader2 size={13} className="animate-spin text-slate-400" />
                                                ) : (
                                                    <select
                                                        value={m.role}
                                                        onChange={e => handleRoleChange(m.id, e.target.value)}
                                                        className="rounded-lg border border-slate-200 bg-white py-1 pl-2 pr-6 text-[12px] font-medium text-slate-700 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                                    >
                                                        {assignableRoles.map(r => (
                                                            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                                                        ))}
                                                    </select>
                                                )
                                            ) : (
                                                <RoleBadge role={m.role} />
                                            )}
                                            {canRemove && (
                                                <button
                                                    onClick={() => setRemovingMembership(m)}
                                                    title={isSelf ? "Leave team" : "Remove member"}
                                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                                                >
                                                    {isSelf ? <X size={13} /> : <Trash2 size={13} />}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Pending invitations */}
                {canInvite && (
                    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                        <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
                            <Clock size={14} className="text-slate-400" />
                            <h2 className="text-[13px] font-bold text-slate-900">Pending invitations</h2>
                            {invitations.length > 0 && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                                    {invitations.length}
                                </span>
                            )}
                        </div>

                        {loading ? (
                            <div className="px-5 py-4 animate-pulse">
                                <div className="h-3 w-48 rounded bg-slate-100" />
                            </div>
                        ) : invitations.length === 0 ? (
                            <div className="px-5 py-8 text-center">
                                <p className="text-[13px] text-slate-400">No pending invitations.</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {invitations.map(inv => (
                                    <div key={inv.id} className="flex items-center gap-3 px-5 py-3.5">
                                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-50">
                                            <Mail size={13} className="text-amber-600" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] font-semibold text-slate-900 truncate">{inv.email}</p>
                                            <p className="text-[11px] text-slate-400">
                                                Invited as {ROLE_LABELS[inv.role]} · expires {formatDate(inv.expires_at)}
                                            </p>
                                        </div>
                                        <button
                                            onClick={() => handleRevokeInvite(inv.id)}
                                            disabled={revokingId === inv.id}
                                            className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200 disabled:opacity-50 transition-colors"
                                        >
                                            {revokingId === inv.id
                                                ? <Loader2 size={11} className="animate-spin" />
                                                : <X size={11} />}
                                            Revoke
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

            </main>

            <AnimatePresence>
                {showTransfer && workspace && (
                    <TransferOwnershipModal
                        members={members}
                        wsId={workspace.id}
                        onClose={() => setShowTransfer(false)}
                        onTransferred={() => { void loadData(); void refreshWs(); }}
                    />
                )}
                {removingMembership && workspace && (
                    <RemoveMemberModal
                        membership={removingMembership}
                        isSelf={removingMembership.user.email === myEmail}
                        wsId={workspace.id}
                        onClose={() => setRemovingMembership(null)}
                        onRemoved={handleMemberRemoved}
                    />
                )}
            </AnimatePresence>
        </div>
    );
}
