"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { motion } from "framer-motion";
import {
    Mail, Lock, ArrowRight, Loader2, RefreshCw, CheckCircle2,
    Search, FlaskConical, Eye, BarChart2,
} from "lucide-react";

interface FieldErrors { email?: string; password?: string; }

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

function GoogleLogo() {
    return (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden>
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
    );
}

const PANEL_FEATURES = [
    { icon: Search,       label: "Hybrid Search + Re-ranking",  desc: "Dense vectors + BM25 + cross-encoder, merged via RRF." },
    { icon: FlaskConical, label: "Evaluation Suite",             desc: "Run automated Q/A eval sets. Get retrieval & answer scores." },
    { icon: Eye,          label: "RAG Inspector",                desc: "See every retrieval decision — chunks, scores, reranked order." },
    { icon: BarChart2,    label: "Analytics Dashboard",          desc: "Query volume, failure rates, token usage, top questions." },
];

export default function LoginPage() {
    return <Suspense><LoginPageInner /></Suspense>;
}

function LoginPageInner() {
    const searchParams = useSearchParams();
    const [email, setEmail]       = useState("");
    const [password, setPassword] = useState("");
    const [fieldErrors, setFieldErrors]   = useState<FieldErrors>({});
    const [isLoading, setIsLoading]       = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [resetSuccess, setResetSuccess]   = useState(false);
    const [showResend, setShowResend]       = useState(false);
    const [resendLoading, setResendLoading] = useState(false);
    const [resendMessage, setResendMessage] = useState("");
    const [showGoogleHint, setShowGoogleHint] = useState(false);

    useEffect(() => {
        if (searchParams.get("reset") === "success") setResetSuccess(true);
        const oauthError = searchParams.get("error");
        if (oauthError) {
            const msg = oauthError === "AccessDenied" ? "Google sign-in was cancelled."
                : oauthError === "OAuthAccountNotLinked" ? "This email is already registered. Sign in with your password."
                : "Google sign-in failed. Please try again.";
            setFieldErrors({ password: msg });
        }
    }, [searchParams]);

    const validate = (): FieldErrors => {
        const e: FieldErrors = {};
        if (!email.trim()) e.email = "Email is required.";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "Enter a valid email.";
        if (!password) e.password = "Password is required.";
        return e;
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors = validate();
        if (Object.keys(errors).length > 0) { setFieldErrors(errors); return; }
        setFieldErrors({}); setShowResend(false); setShowGoogleHint(false); setResendMessage(""); setIsLoading(true);
        const plan = searchParams.get("plan");
        const callbackUrl = plan === "pro" ? "/dashboard?upgrade=pro" : "/dashboard";
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15_000);
        try {
            const res = await signIn("credentials", { redirect: false, email, password, callbackUrl });
            if (res?.error) {
                try {
                    const check = await fetch(`${BACKEND_URL}/api/auth/login/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }), signal: controller.signal });
                    const data  = await check.json();
                    if (data.code === "email_unverified") { setFieldErrors({ password: "Email not verified. Check your inbox." }); setShowResend(true); return; }
                    if (data.code === "google_only")      { setFieldErrors({ email: "This account uses Google sign-in." }); setShowGoogleHint(true); return; }
                } catch { /* ignore */ }
                setFieldErrors({ password: "Invalid email or password." });
            } else { window.location.href = callbackUrl; }
        } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") {
                setFieldErrors({ password: "Request timed out. Please try again." });
            } else {
                setFieldErrors({ password: "An error occurred. Please try again." });
            }
        } finally {
            clearTimeout(timeoutId);
            setIsLoading(false);
        }
    };

    const handleResend = async () => {
        setResendLoading(true); setResendMessage("");
        try {
            const res  = await fetch(`${BACKEND_URL}/api/auth/resend-verification/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
            const data = await res.json();
            setResendMessage(data.detail ?? "Verification email sent.");
        } catch { setResendMessage("Could not send email. Please try again."); }
        finally { setResendLoading(false); }
    };

    const handleGoogleSignIn = async () => {
        setGoogleLoading(true);
        const plan = searchParams.get("plan");
        await signIn("google", { callbackUrl: plan === "pro" ? "/dashboard?upgrade=pro" : "/dashboard" });
    };

    const inputCls = (field: keyof FieldErrors) =>
        `block w-full pl-10 pr-3 py-2.5 border rounded-md bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 text-[13px] transition-all ${
            fieldErrors[field]
                ? "border-red-400 focus:ring-red-500/20 focus:border-red-400"
                : "border-slate-200 focus:ring-primary-500/20 focus:border-primary-500"
        }`;

    return (
        <div className="min-h-screen flex">

            {/* ── Left panel (md+) ─────────────────────────────────────────── */}
            <div className="hidden md:flex md:w-[46%] bg-slate-950 flex-col justify-between p-12 relative overflow-hidden">
                {/* Grid texture */}
                <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)", backgroundSize: "48px 48px" }} />
                <div className="absolute top-0 left-0 w-[400px] h-[300px] rounded-full bg-primary-600/8 blur-3xl pointer-events-none" />

                <div className="relative">
                    {/* Brand */}
                    <Link href="/" className="flex items-center gap-2.5 mb-14 w-fit">
                        <div className="w-7 h-7 rounded-lg bg-primary-600 flex items-center justify-center">
                            <Search size={13} className="text-white" />
                        </div>
                        <span className="font-heading text-[15px] font-bold text-white">RAG Studio</span>
                    </Link>

                    {/* Value headline */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5 }}
                    >
                        <h2 className="font-heading text-3xl font-bold text-white leading-[1.15] tracking-tight mb-4">
                            Your AI assistant
                            <br />is waiting.
                        </h2>
                        <p className="text-[14px] text-slate-400 leading-relaxed max-w-xs">
                            Sign in to access your projects, run evaluations,
                            and inspect every retrieval decision.
                        </p>
                    </motion.div>

                    {/* Features */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5, delay: 0.15 }}
                        className="mt-10 space-y-5"
                    >
                        {PANEL_FEATURES.map((f, i) => (
                            <div key={i} className="flex items-start gap-3">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 border border-slate-700 mt-0.5">
                                    <f.icon size={13} className="text-primary-400" />
                                </div>
                                <div>
                                    <p className="text-[13px] font-semibold text-white">{f.label}</p>
                                    <p className="text-[12px] text-slate-500 leading-relaxed">{f.desc}</p>
                                </div>
                            </div>
                        ))}
                    </motion.div>
                </div>

                {/* Stats footer */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.5, delay: 0.3 }}
                    className="relative grid grid-cols-3 gap-0 border border-slate-800 rounded-xl overflow-hidden"
                >
                    {[
                        { val: "89%",   label: "answer accuracy"  },
                        { val: "< 2s",  label: "response time"    },
                        { val: "0",     label: "hallucinations"   },
                    ].map((s, i) => (
                        <div key={i} className={`px-4 py-4 ${i < 2 ? "border-r border-slate-800" : ""}`}>
                            <p className="font-heading text-xl font-bold text-white">{s.val}</p>
                            <p className="text-[10px] text-slate-500 mt-0.5">{s.label}</p>
                        </div>
                    ))}
                </motion.div>
            </div>

            {/* ── Right panel — form ───────────────────────────────────────── */}
            <div className="flex-1 bg-[#F7F6F1] flex items-center justify-center px-6 py-16">
                <div className="w-full max-w-sm">

                    <div className="mb-7 text-center">
                        {/* Mobile brand */}
                        <Link href="/" className="flex items-center justify-center gap-2 mb-6 md:hidden">
                            <div className="w-6 h-6 rounded-md bg-primary-600 flex items-center justify-center">
                                <Search size={11} className="text-white" />
                            </div>
                            <span className="font-heading text-[14px] font-bold text-slate-900">RAG Studio</span>
                        </Link>
                        <h1 className="font-heading text-2xl font-bold text-slate-900 tracking-tight">Welcome back</h1>
                        <p className="mt-1 text-[13px] text-slate-500">Sign in to your workspace.</p>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm">

                        {resetSuccess && (
                            <div className="mb-5 flex items-start gap-2.5 px-3 py-2.5 rounded-md bg-emerald-50 border border-emerald-200">
                                <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" />
                                <p className="text-[12px] text-emerald-700">Password reset successfully. Sign in with your new password.</p>
                            </div>
                        )}

                        {/* Google */}
                        <button
                            type="button"
                            onClick={handleGoogleSignIn}
                            disabled={googleLoading || isLoading}
                            className="w-full inline-flex justify-center items-center gap-2.5 py-2.5 px-4 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-medium text-slate-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            {googleLoading ? <Loader2 size={14} className="animate-spin text-slate-400" /> : <GoogleLogo />}
                            {googleLoading ? "Redirecting…" : "Continue with Google"}
                        </button>

                        <div className="my-5 relative">
                            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200" /></div>
                            <div className="relative flex justify-center"><span className="px-3 bg-white text-[11px] text-slate-400">or</span></div>
                        </div>

                        <form className="space-y-4" onSubmit={handleLogin} noValidate>
                            {/* Email */}
                            <div>
                                <label htmlFor="email" className="label">Email</label>
                                <div className="relative mt-1.5">
                                    <Mail size={14} className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${fieldErrors.email ? "text-red-500" : "text-slate-400"}`} />
                                    <input id="email" type="email" autoComplete="email" value={email}
                                        onChange={(e) => { setEmail(e.target.value); setFieldErrors(p => ({ ...p, email: undefined })); setShowGoogleHint(false); }}
                                        className={inputCls("email")} />
                                </div>
                                {fieldErrors.email && (
                                    <div className="mt-1.5">
                                        <p className="text-[11px] text-red-600">{fieldErrors.email}</p>
                                        {showGoogleHint && (
                                            <button type="button" onClick={handleGoogleSignIn} disabled={googleLoading}
                                                className="mt-1 inline-flex items-center gap-1.5 text-[12px] text-primary-600 hover:text-primary-700 transition-colors disabled:opacity-50">
                                                <GoogleLogo /> Continue with Google instead
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Password */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label htmlFor="password" className="label">Password</label>
                                    <Link href="/forgot-password" className="text-[12px] text-slate-500 hover:text-slate-700 transition-colors">Forgot?</Link>
                                </div>
                                <div className="relative">
                                    <Lock size={14} className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${fieldErrors.password ? "text-red-500" : "text-slate-400"}`} />
                                    <input id="password" type="password" autoComplete="current-password" value={password}
                                        onChange={(e) => { setPassword(e.target.value); setFieldErrors(p => ({ ...p, password: undefined })); }}
                                        className={inputCls("password")} />
                                </div>
                                {fieldErrors.password && (
                                    <div className="mt-1.5">
                                        <p className="text-[11px] text-red-600">{fieldErrors.password}</p>
                                        {showResend && (
                                            <div className="mt-1.5">
                                                <button type="button" onClick={handleResend} disabled={resendLoading}
                                                    className="inline-flex items-center gap-1.5 text-[12px] text-primary-600 hover:text-primary-700 transition-colors disabled:opacity-50">
                                                    {resendLoading ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                                                    {resendLoading ? "Sending…" : "Resend verification email"}
                                                </button>
                                                {resendMessage && <p className="mt-1 text-[11px] text-slate-500">{resendMessage}</p>}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            <button type="submit" disabled={isLoading || googleLoading}
                                className="w-full flex justify-center items-center gap-2 py-2.5 rounded-md text-[13px] font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-1"
                            >
                                {isLoading
                                    ? <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                                    : <>Sign in <ArrowRight size={13} /></>}
                            </button>
                        </form>
                    </div>

                    <p className="mt-5 text-center text-[13px] text-slate-500">
                        No account?{" "}
                        <Link href="/register" className="font-semibold text-slate-900 hover:text-primary-600 transition-colors">Create one free</Link>
                    </p>
                </div>
            </div>

        </div>
    );
}
