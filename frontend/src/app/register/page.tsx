"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import {
    Mail, Lock, User, Building2, ArrowRight, Loader2, CheckCircle2, RefreshCw,
    Search, FlaskConical, Zap, Eye,
} from "lucide-react";

interface FieldErrors { name?: string; email?: string; company?: string; password?: string; password2?: string; }
type PageState = "form" | "email_sent" | "unverified" | "google_account" | "email_exists";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://127.0.0.1:8000";

async function resendVerification(email: string): Promise<{ ok: boolean; message: string }> {
    try {
        const res  = await fetch(`${BACKEND_URL}/api/auth/resend-verification/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
        const data = await res.json();
        return { ok: res.ok, message: data.detail ?? "Email sent." };
    } catch { return { ok: false, message: "Could not send email. Please try again." }; }
}

function GoogleLogo({ size = 16 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
    );
}

const FREE_INCLUDES = [
    "3 projects — full features on each",
    "Hybrid search + neural re-ranking",
    "Evaluation suite with scoring",
    "RAG Inspector — debug every answer",
    "Embeddable widget + REST API",
    "Analytics & feedback loop",
];

const STEPS = [
    { icon: Zap,          label: "Upload your docs",   desc: "PDF, DOCX, images — indexed in seconds." },
    { icon: Search,       label: "Configure retrieval", desc: "Hybrid search, HyDE, multi-query, reranker." },
    { icon: FlaskConical, label: "Evaluate & deploy",   desc: "Run eval sets, then ship with one script tag." },
];

export default function RegisterPage() { return <Suspense><RegisterPageInner /></Suspense>; }

function RegisterPageInner() {
    const searchParams = useSearchParams();
    const plan = searchParams.get("plan") ?? "free";

    const [pageState, setPageState] = useState<PageState>("form");
    const [submittedEmail, setSubmittedEmail] = useState("");
    const [name, setName]           = useState("");
    const [email, setEmail]         = useState("");
    const [company, setCompany]     = useState("");
    const [password, setPassword]   = useState("");
    const [password2, setPassword2] = useState("");
    const [fieldErrors, setFieldErrors]   = useState<FieldErrors>({});
    const [isLoading, setIsLoading]       = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [resendLoading, setResendLoading] = useState(false);
    const [resendMessage, setResendMessage] = useState("");

    const clearError = (field: keyof FieldErrors) => setFieldErrors(prev => ({ ...prev, [field]: undefined }));

    const validate = (): FieldErrors => {
        const e: FieldErrors = {};
        if (!name.trim())  e.name     = "Full name is required.";
        if (!email.trim()) e.email    = "Email is required.";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "Enter a valid email address.";
        if (!password)     e.password = "Password is required.";
        else if (password.length < 8) e.password = "Password must be at least 8 characters.";
        if (!password2)    e.password2 = "Please confirm your password.";
        else if (password !== password2) e.password2 = "Passwords do not match.";
        return e;
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors = validate();
        if (Object.keys(errors).length > 0) { setFieldErrors(errors); return; }
        setFieldErrors({}); setIsLoading(true);
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15_000);
        try {
            const res  = await fetch(`${BACKEND_URL}/api/auth/register/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ full_name: name, email, company_name: company, password, password2, plan }), signal: controller.signal });
            const data = await res.json();
            if (res.status === 201)             { setSubmittedEmail(email); setPageState("email_sent");     return; }
            if (data.code === "google_account") { setSubmittedEmail(email); setPageState("google_account"); return; }
            if (data.code === "email_exists")   { setSubmittedEmail(email); setPageState("email_exists");   return; }
            if (data.email?.[0]?.includes("not verified")) { setSubmittedEmail(email); setPageState("unverified"); return; }
            const be: FieldErrors = {};
            if (data.email)             be.email    = Array.isArray(data.email)             ? data.email[0]             : data.email;
            if (data.password)          be.password = Array.isArray(data.password)          ? data.password[0]          : data.password;
            if (data.full_name)         be.name     = Array.isArray(data.full_name)         ? data.full_name[0]         : data.full_name;
            if (data.non_field_errors)  be.password = Array.isArray(data.non_field_errors)  ? data.non_field_errors[0]  : data.non_field_errors;
            if (Object.keys(be).length === 0) be.password = data.detail || "Registration failed. Please try again.";
            setFieldErrors(be);
        } catch (err: unknown) {
            if (err instanceof Error && err.name === "AbortError") {
                setFieldErrors({ password: "Request timed out. Please try again." });
            } else {
                setFieldErrors({ password: "An unexpected error occurred." });
            }
        } finally {
            clearTimeout(timeoutId);
            setIsLoading(false);
        }
    };

    const handleResend = async () => {
        setResendLoading(true); setResendMessage("");
        const result = await resendVerification(submittedEmail);
        setResendMessage(result.message); setResendLoading(false);
    };

    const handleGoogleSignIn = async () => {
        setGoogleLoading(true);
        document.cookie = `intended_plan=${plan}; path=/; max-age=300; SameSite=Lax`;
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
                <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)", backgroundSize: "48px 48px" }} />
                <div className="absolute bottom-0 right-0 w-[400px] h-[300px] rounded-full bg-primary-600/8 blur-3xl pointer-events-none" />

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
                            Build your AI assistant
                            <br />in 5 minutes.
                        </h2>
                        <p className="text-[14px] text-slate-400 leading-relaxed max-w-xs">
                            Upload your docs. Get cited, accurate answers instantly.
                            Evaluate quality. Ship to production.
                        </p>
                    </motion.div>

                    {/* 3-step process */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5, delay: 0.1 }}
                        className="mt-10 space-y-4"
                    >
                        {STEPS.map((step, i) => (
                            <div key={i} className="flex items-start gap-3">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 border border-slate-700 mt-0.5">
                                    <step.icon size={13} className="text-primary-400" />
                                </div>
                                <div>
                                    <p className="text-[13px] font-semibold text-white">{step.label}</p>
                                    <p className="text-[12px] text-slate-500 leading-relaxed">{step.desc}</p>
                                </div>
                            </div>
                        ))}
                    </motion.div>

                    {/* Free plan includes */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.5, delay: 0.2 }}
                        className="mt-10 bg-slate-900 border border-slate-800 rounded-xl p-5"
                    >
                        <div className="flex items-center gap-2 mb-4">
                            <Eye size={13} className="text-primary-400" />
                            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-primary-400">Free plan includes</p>
                        </div>
                        <ul className="space-y-2">
                            {FREE_INCLUDES.map((item, i) => (
                                <li key={i} className="flex items-center gap-2 text-[12px] text-slate-400">
                                    <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                                    {item}
                                </li>
                            ))}
                        </ul>
                    </motion.div>
                </div>

                {/* No CC footer */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.5, delay: 0.35 }}
                    className="relative flex items-center gap-3 border border-slate-800 rounded-xl px-5 py-4"
                >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                        <CheckCircle2 size={13} className="text-emerald-400" />
                    </div>
                    <div>
                        <p className="text-[13px] font-semibold text-white">No credit card required</p>
                        <p className="text-[11px] text-slate-500">Free forever. Upgrade only when your team grows.</p>
                    </div>
                </motion.div>
            </div>

            {/* ── Right panel — form ───────────────────────────────────────── */}
            <div className="flex-1 bg-[#F7F6F1] flex items-center justify-center px-6 py-16">
                <div className="w-full max-w-sm">

                    <AnimatePresence mode="wait">

                        {/* ── Post-submit states ─────────────────────────────────── */}
                        {pageState === "email_sent" && (
                            <motion.div key="sent" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                                className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm text-center">
                                <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto mb-4">
                                    <CheckCircle2 size={22} className="text-emerald-600" />
                                </div>
                                <h2 className="font-heading text-xl font-bold text-slate-900 mb-1">Check your inbox</h2>
                                <p className="text-[13px] text-slate-500 mb-1">We sent a verification link to</p>
                                <p className="text-[13px] font-semibold text-slate-800 mb-4">{submittedEmail}</p>
                                <p className="text-[12px] text-slate-400 mb-5 leading-relaxed">Click the link to activate your account. Check spam if you don&apos;t see it.</p>
                                <button onClick={handleResend} disabled={resendLoading}
                                    className="inline-flex items-center gap-1.5 text-[12px] text-primary-600 hover:text-primary-700 transition-colors disabled:opacity-50">
                                    {resendLoading ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                                    Resend email
                                </button>
                                {resendMessage && <p className="mt-2 text-[11px] text-slate-500">{resendMessage}</p>}
                            </motion.div>
                        )}

                        {pageState === "unverified" && (
                            <motion.div key="unverified" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                                className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm text-center">
                                <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto mb-4">
                                    <Mail size={20} className="text-amber-600" />
                                </div>
                                <h2 className="font-heading text-xl font-bold text-slate-900 mb-1">Verify your email</h2>
                                <p className="text-[13px] text-slate-500 mb-5"><span className="font-semibold text-slate-700">{submittedEmail}</span> is registered but not verified.</p>
                                <button onClick={handleResend} disabled={resendLoading}
                                    className="w-full flex justify-center items-center gap-2 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-[13px] font-semibold transition-colors disabled:opacity-50">
                                    {resendLoading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                                    {resendLoading ? "Sending…" : "Resend verification email"}
                                </button>
                                {resendMessage && <p className="mt-3 text-[11px] text-slate-500">{resendMessage}</p>}
                                <button onClick={() => { setPageState("form"); setResendMessage(""); }} className="mt-3 text-[12px] text-slate-400 hover:text-slate-600 transition-colors">Use a different email</button>
                            </motion.div>
                        )}

                        {pageState === "google_account" && (
                            <motion.div key="google" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                                className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm text-center">
                                <div className="w-12 h-12 rounded-full bg-primary-50 border border-primary-200 flex items-center justify-center mx-auto mb-4">
                                    <GoogleLogo size={22} />
                                </div>
                                <h2 className="font-heading text-xl font-bold text-slate-900 mb-1">Already using Google</h2>
                                <p className="text-[13px] text-slate-500 mb-5"><span className="font-semibold text-slate-700">{submittedEmail}</span> is linked to a Google account.</p>
                                <button onClick={handleGoogleSignIn} disabled={googleLoading}
                                    className="w-full flex justify-center items-center gap-2.5 py-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-md text-[13px] font-medium transition-colors disabled:opacity-50">
                                    {googleLoading ? <Loader2 size={13} className="animate-spin text-slate-400" /> : <GoogleLogo />}
                                    {googleLoading ? "Redirecting…" : "Continue with Google"}
                                </button>
                                <button onClick={() => { setPageState("form"); setResendMessage(""); }} className="mt-3 text-[12px] text-slate-400 hover:text-slate-600 transition-colors">Use a different email</button>
                            </motion.div>
                        )}

                        {pageState === "email_exists" && (
                            <motion.div key="exists" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                                className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm text-center">
                                <div className="w-12 h-12 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto mb-4">
                                    <User size={20} className="text-slate-600" />
                                </div>
                                <h2 className="font-heading text-xl font-bold text-slate-900 mb-1">Email already taken</h2>
                                <p className="text-[13px] text-slate-500 mb-5"><span className="font-semibold text-slate-700">{submittedEmail}</span> already has an account.</p>
                                <Link href="/login" className="w-full flex justify-center items-center gap-2 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md text-[13px] font-semibold transition-colors">
                                    Sign in instead <ArrowRight size={13} />
                                </Link>
                                <button onClick={() => { setPageState("form"); setResendMessage(""); }} className="mt-3 text-[12px] text-slate-400 hover:text-slate-600 transition-colors">Use a different email</button>
                            </motion.div>
                        )}

                        {/* ── Registration form ──────────────────────────────────── */}
                        {pageState === "form" && (
                            <motion.div key="form" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                                <div className="mb-7 text-center">
                                    {/* Mobile brand */}
                                    <Link href="/" className="flex items-center justify-center gap-2 mb-6 md:hidden">
                                        <div className="w-6 h-6 rounded-md bg-primary-600 flex items-center justify-center">
                                            <Search size={11} className="text-white" />
                                        </div>
                                        <span className="font-heading text-[14px] font-bold text-slate-900">RAG Studio</span>
                                    </Link>
                                    <h1 className="font-heading text-2xl font-bold text-slate-900 tracking-tight">
                                        {plan === "pro" ? "Sign up for Pro" : "Create your account"}
                                    </h1>
                                    <p className="mt-1 text-[13px] text-slate-500">
                                        {plan === "pro" ? "Complete your details to start your Pro plan." : "Free forever. No credit card needed."}
                                    </p>
                                </div>

                                <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
                                    {/* Google */}
                                    <button type="button" onClick={handleGoogleSignIn} disabled={googleLoading || isLoading}
                                        className="w-full inline-flex justify-center items-center gap-2.5 py-2.5 px-4 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-medium text-slate-700 transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
                                        {googleLoading ? <Loader2 size={14} className="animate-spin text-slate-400" /> : <GoogleLogo />}
                                        {googleLoading ? "Redirecting…" : "Continue with Google"}
                                    </button>

                                    <div className="my-5 relative">
                                        <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200" /></div>
                                        <div className="relative flex justify-center"><span className="px-3 bg-white text-[11px] text-slate-400">or</span></div>
                                    </div>

                                    <form className="space-y-4" onSubmit={handleRegister} noValidate>
                                        <div>
                                            <label htmlFor="name" className="label">Full name</label>
                                            <div className="relative mt-1.5">
                                                <User size={14} className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${fieldErrors.name ? "text-red-500" : "text-slate-400"}`} />
                                                <input id="name" type="text" autoComplete="name" value={name}
                                                    onChange={(e) => { setName(e.target.value); clearError("name"); }}
                                                    className={inputCls("name")} />
                                            </div>
                                            {fieldErrors.name && <p className="mt-1 text-[11px] text-red-600">{fieldErrors.name}</p>}
                                        </div>

                                        <div>
                                            <label htmlFor="company" className="label">Company <span className="text-slate-400 font-normal">(optional)</span></label>
                                            <div className="relative mt-1.5">
                                                <Building2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                                                <input id="company" type="text" autoComplete="organization" value={company}
                                                    onChange={(e) => setCompany(e.target.value)}
                                                    className={inputCls("company")} />
                                            </div>
                                        </div>

                                        <div>
                                            <label htmlFor="email" className="label">Email address</label>
                                            <div className="relative mt-1.5">
                                                <Mail size={14} className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${fieldErrors.email ? "text-red-500" : "text-slate-400"}`} />
                                                <input id="email" type="email" autoComplete="email" value={email}
                                                    onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
                                                    className={inputCls("email")} />
                                            </div>
                                            {fieldErrors.email && <p className="mt-1 text-[11px] text-red-600">{fieldErrors.email}</p>}
                                        </div>

                                        <div>
                                            <label htmlFor="password" className="label">Password</label>
                                            <div className="relative mt-1.5">
                                                <Lock size={14} className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${fieldErrors.password ? "text-red-500" : "text-slate-400"}`} />
                                                <input id="password" type="password" autoComplete="new-password" value={password}
                                                    onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
                                                    className={inputCls("password")} />
                                            </div>
                                            {fieldErrors.password
                                                ? <p className="mt-1 text-[11px] text-red-600">{fieldErrors.password}</p>
                                                : <p className="mt-1 text-[11px] text-slate-400">At least 8 characters.</p>}
                                        </div>

                                        <div>
                                            <label htmlFor="password2" className="label">Confirm password</label>
                                            <div className="relative mt-1.5">
                                                <Lock size={14} className={`absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${fieldErrors.password2 ? "text-red-500" : "text-slate-400"}`} />
                                                <input id="password2" type="password" autoComplete="new-password" value={password2}
                                                    onChange={(e) => { setPassword2(e.target.value); clearError("password2"); }}
                                                    className={inputCls("password2")} />
                                            </div>
                                            {fieldErrors.password2 && <p className="mt-1 text-[11px] text-red-600">{fieldErrors.password2}</p>}
                                        </div>

                                        <p className="text-[11px] text-slate-400 leading-relaxed">
                                            By signing up you agree to our{" "}
                                            <a href="#" className="font-medium text-slate-600 hover:text-slate-800 underline underline-offset-2">Terms</a>{" "}and{" "}
                                            <a href="#" className="font-medium text-slate-600 hover:text-slate-800 underline underline-offset-2">Privacy Policy</a>.
                                        </p>

                                        <button type="submit" disabled={isLoading || googleLoading}
                                            className="w-full flex justify-center items-center gap-2 py-2.5 rounded-md text-[13px] font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                                            {isLoading
                                                ? <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                                                : <>Create account <ArrowRight size={13} /></>}
                                        </button>
                                    </form>
                                </div>

                                <p className="mt-5 text-center text-[13px] text-slate-500">
                                    Already have an account?{" "}
                                    <Link href={`/login${plan === "pro" ? "?plan=pro" : ""}`} className="font-semibold text-slate-900 hover:text-primary-600 transition-colors">Sign in</Link>
                                </p>
                            </motion.div>
                        )}

                    </AnimatePresence>
                </div>
            </div>

        </div>
    );
}
