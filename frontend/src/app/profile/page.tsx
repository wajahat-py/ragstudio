"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { motion } from "framer-motion";
import {
    Loader2, Save, Mail, User, Building2, KeyRound,
    CheckCircle2, AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import Sidebar from "@/components/Sidebar";
import { api } from "@/services/api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface UserProfile {
    id: number;
    email: string;
    first_name: string;
    last_name: string;
    full_name: string;
    company_name: string;
    auth_provider: string;
    has_google: boolean;
    has_password: boolean;
}

// ── Avatar ────────────────────────────────────────────────────────────────────

function AvatarInitials({ name, email }: { name: string; email: string }) {
    const raw = name.trim() || email;
    const parts = raw.split(/\s+/);
    const initials = parts.length >= 2
        ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
        : raw.slice(0, 2).toUpperCase();

    return (
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-600 text-white text-[22px] font-bold select-none shadow-sm">
            {initials}
        </div>
    );
}

// ── Section card ──────────────────────────────────────────────────────────────

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/60">
                <h3 className="font-heading text-[14px] font-bold text-slate-800">{title}</h3>
                {description && <p className="text-[12px] text-slate-500 mt-0.5">{description}</p>}
            </div>
            <div className="px-6 py-5">{children}</div>
        </div>
    );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ProfilePage() {
    const { status } = useSession();
    const router = useRouter();

    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(true);

    // form state
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [company, setCompany] = useState("");
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        if (status === "unauthenticated") router.replace("/login");
    }, [status, router]);

    useEffect(() => {
        if (status !== "authenticated") return;
        api.get("/api/auth/me/")
            .then(res => {
                const p: UserProfile = res.data;
                setProfile(p);
                setFirstName(p.first_name || "");
                setLastName(p.last_name || "");
                setCompany(p.company_name || "");
            })
            .catch(() => toast.error("Failed to load profile."))
            .finally(() => setLoading(false));
    }, [status]);

    const handleSave = async () => {
        setSaving(true);
        setSaved(false);
        try {
            const res = await api.patch("/api/auth/me/", {
                first_name: firstName.trim(),
                last_name: lastName.trim(),
                company_name: company.trim(),
            });
            setProfile(res.data);
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
            toast.success("Profile updated.");
        } catch {
            toast.error("Failed to save changes.");
        } finally {
            setSaving(false);
        }
    };

    const isDirty =
        profile &&
        (firstName.trim() !== (profile.first_name || "") ||
            lastName.trim() !== (profile.last_name || "") ||
            company.trim() !== (profile.company_name || ""));

    if (status === "loading" || loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#F7F6F1]">
                <Loader2 size={24} className="animate-spin text-slate-400" />
            </div>
        );
    }

    if (!profile) return null;

    const inputCls =
        "w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-[14px] text-slate-800 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all";

    return (
        <div className="flex min-h-screen bg-[#F7F6F1]">
            <Sidebar />

            <main className="flex-1 overflow-y-auto pb-16">
                <div className="max-w-2xl mx-auto px-6 py-8 space-y-6">

                    {/* Header */}
                    <div className="flex items-center gap-4">
                        <AvatarInitials name={profile.full_name} email={profile.email} />
                        <div>
                            <h1 className="font-heading text-[20px] font-bold text-slate-900 leading-tight">
                                {profile.full_name || "Your profile"}
                            </h1>
                            <p className="text-[13px] text-slate-500 mt-0.5">{profile.email}</p>
                        </div>
                    </div>

                    {/* Personal info */}
                    <Section
                        title="Personal information"
                        description="Your name and company are visible to workspace members."
                    >
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                        First name
                                    </label>
                                    <div className="relative">
                                        <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                        <input
                                            value={firstName}
                                            onChange={e => setFirstName(e.target.value)}
                                            placeholder="First name"
                                            className={`${inputCls} pl-9`}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                        Last name
                                    </label>
                                    <input
                                        value={lastName}
                                        onChange={e => setLastName(e.target.value)}
                                        placeholder="Last name"
                                        className={inputCls}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-[12px] font-semibold text-slate-600 mb-1.5">
                                    Company <span className="font-normal text-slate-400">(optional)</span>
                                </label>
                                <div className="relative">
                                    <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                    <input
                                        value={company}
                                        onChange={e => setCompany(e.target.value)}
                                        placeholder="Your company or organization"
                                        className={`${inputCls} pl-9`}
                                    />
                                </div>
                            </div>

                            <div className="flex items-center justify-between pt-1">
                                {saved ? (
                                    <motion.span
                                        initial={{ opacity: 0, y: 4 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        className="flex items-center gap-1.5 text-[13px] text-green-600"
                                    >
                                        <CheckCircle2 size={14} /> Saved
                                    </motion.span>
                                ) : <span />}

                                <button
                                    onClick={handleSave}
                                    disabled={saving || !isDirty}
                                    className="flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-[13px] font-semibold text-white hover:bg-primary-700 disabled:opacity-40 transition-colors"
                                >
                                    {saving
                                        ? <Loader2 size={14} className="animate-spin" />
                                        : <Save size={14} />
                                    }
                                    Save changes
                                </button>
                            </div>
                        </div>
                    </Section>

                    {/* Email */}
                    <Section
                        title="Email address"
                        description="Your login email. Contact support to change it."
                    >
                        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                            <Mail size={15} className="text-slate-400 shrink-0" />
                            <span className="text-[14px] text-slate-700">{profile.email}</span>
                            {profile.has_google && (
                                <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-100 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                                    Google
                                </span>
                            )}
                        </div>
                    </Section>

                    {/* Password */}
                    <Section
                        title="Password"
                        description={profile.has_password
                            ? "You sign in with a password."
                            : "You sign in with Google — no password is set."}
                    >
                        {profile.has_password ? (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-[13px] text-slate-600">
                                    <KeyRound size={15} className="text-slate-400" />
                                    Password set — use the link below to change it.
                                </div>
                                <a
                                    href="/forgot-password"
                                    className="text-[13px] font-medium text-primary-600 hover:text-primary-700 transition-colors"
                                >
                                    Change password →
                                </a>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2 text-[13px] text-slate-500">
                                <AlertTriangle size={14} className="text-amber-400" />
                                Your account uses Google sign-in. To add a password, sign out and use "Forgot password" with your email.
                            </div>
                        )}
                    </Section>

                </div>
            </main>
        </div>
    );
}
