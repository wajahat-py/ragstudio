"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
    Mail, Loader2, Send, MessageSquare, CheckCircle2,
    Search, FlaskConical, Eye, BarChart2, Sparkles,
} from "lucide-react";

interface FieldErrors { name?: string; email?: string; company?: string; message?: string; }

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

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
    const [isDemoLoading, setIsDemoLoading] = useState(false);
    const [contactForm, setContactForm] = useState({
        name: "",
        email: "",
        company: "",
        message: "",
    });
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [isContactSubmitting, setIsContactSubmitting] = useState(false);
    const [contactSuccess, setContactSuccess] = useState(false);
    const [sessionId, setSessionId] = useState<string | null>(null);

    const handleDemoLogin = async () => {
        setIsDemoLoading(true);
        try {
            console.log("🚀 Starting demo login...");

            // Call backend directly for demo login
            const tokenRes = await fetch(`${BACKEND_URL}/api/auth/demo-login/`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            });

            console.log("📡 Backend response status:", tokenRes.status);

            if (!tokenRes.ok) {
                console.error("❌ Demo login failed");
                setFieldErrors({ name: "Demo login failed. Please try again." });
                setIsDemoLoading(false);
                return;
            }

            const tokenData = await tokenRes.json();
            console.log("✅ Got demo tokens, storing in localStorage...");

            // Store tokens in localStorage for the app to use
            localStorage.setItem("demo_access_token", tokenData.access);
            localStorage.setItem("demo_refresh_token", tokenData.refresh);
            localStorage.setItem("demo_session_id", tokenData.session_id);
            localStorage.setItem("demo_user_info", JSON.stringify(tokenData.user));
            localStorage.setItem("is_demo_user", "true");

            setSessionId(tokenData.session_id);

            console.log("🎯 Redirecting to dashboard...");
            // Redirect to dashboard
            window.location.href = "/dashboard";

        } catch (error) {
            console.error("❌ Demo login error:", error);
            setFieldErrors({ name: "Demo login failed. Please try again." });
            setIsDemoLoading(false);
        }
    };

    const handleContactSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const errors: FieldErrors = {};

        if (!contactForm.name.trim()) errors.name = "Name is required.";
        if (!contactForm.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactForm.email)) {
            errors.email = "Enter a valid email.";
        }
        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            return;
        }

        setFieldErrors({});
        setIsContactSubmitting(true);

        try {
            const res = await fetch(`${BACKEND_URL}/api/auth/contact-sales/`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...contactForm,
                    session_id: sessionId || undefined,
                }),
            });

            if (res.ok) {
                setContactSuccess(true);
                setContactForm({ name: "", email: "", company: "", message: "" });
            } else {
                const data = await res.json();
                setFieldErrors({ name: data.detail || "Failed to send message. Please try again." });
            }
        } catch {
            setFieldErrors({ name: "Network error. Please try again." });
        } finally {
            setIsContactSubmitting(false);
        }
    };

    const inputCls = (field: keyof FieldErrors) =>
        `block w-full px-3 py-2.5 border rounded-md bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 text-[13px] transition-all ${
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
                        <div className="w-7 h-7 rounded-md bg-primary-600 flex items-center justify-center">
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                                <path d="M2 4h4v2H2V4zm0 4h8v2H2V8zm6-4h4v2H8V4z" fill="white" />
                            </svg>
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
                            Experience the power
                            <br />of RAG Studio.
                        </h2>
                        <p className="text-[14px] text-slate-400 leading-relaxed max-w-xs">
                            Try our AI-powered document intelligence platform
                            with a free demo session. No signup required.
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

            {/* ── Right panel — demo access & contact ───────────────────────── */}
            <div className="flex-1 bg-[#F7F6F1] flex items-center justify-center px-6 py-16">
                <div className="w-full max-w-sm">

                    <div className="mb-7 text-center">
                        {/* Mobile brand */}
                        <Link href="/" className="flex items-center justify-center gap-2.5 mb-6 md:hidden">
                            <div className="w-7 h-7 rounded-md bg-primary-600 flex items-center justify-center">
                                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                                    <path d="M2 4h4v2H2V4zm0 4h8v2H2V8zm6-4h4v2H8V4z" fill="white" />
                                </svg>
                            </div>
                            <span className="font-heading text-[15px] font-bold text-slate-900">RAG Studio</span>
                        </Link>
                        <h1 className="font-heading text-2xl font-bold text-slate-900 tracking-tight">Try RAG Studio Free</h1>
                        <p className="mt-1 text-[13px] text-slate-500">Experience the full platform with demo access</p>
                    </div>

                    {/* Demo Login Card */}
                    <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm mb-6">
                        <div className="text-center mb-6">
                            <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center">
                                <Sparkles size={20} className="text-white" />
                            </div>
                            <h2 className="font-heading text-lg font-bold text-slate-900 mb-2">Start Demo Session</h2>
                            <p className="text-[13px] text-slate-500 leading-relaxed">
                                Get instant access to all RAG Studio features. No signup or credit card required.
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={handleDemoLogin}
                            disabled={isDemoLoading}
                            className="w-full flex justify-center items-center gap-2 py-3 rounded-md text-[14px] font-semibold text-white bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-700 hover:to-primary-600 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg transform hover:-translate-y-0.5 transition-transform duration-200"
                        >
                            {isDemoLoading ? (
                                <>
                                    <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                                    Starting Demo...
                                </>
                            ) : (
                                <>
                                    <Sparkles size={16} />
                                    Start Demo Session
                                </>
                            )}
                        </button>


                    </div>

                    {/* Contact Form */}
                    <div className="bg-white border border-slate-200 rounded-xl p-8 shadow-sm">
                        <div className="flex items-center gap-2 mb-4">
                            <MessageSquare size={16} className="text-primary-600" />
                            <h3 className="font-heading text-sm font-bold text-slate-900">Interested in Full Access?</h3>
                        </div>
                        <p className="text-[12px] text-slate-500 mb-5 leading-relaxed">
                            Contact us for enterprise pricing, custom deployments, or team licenses.
                        </p>

                        {contactSuccess ? (
                            <div className="py-4 flex items-center justify-center gap-2 text-emerald-600 bg-emerald-50 rounded-md border border-emerald-200">
                                <CheckCircle2 size={16} />
                                <span className="text-[13px] font-medium">Message sent! We'll be in touch soon.</span>
                            </div>
                        ) : (
                            <form className="space-y-3" onSubmit={handleContactSubmit} noValidate>
                                {/* Name */}
                                <div>
                                    <label htmlFor="contact-name" className="label text-[12px]">Name *</label>
                                    <input
                                        id="contact-name"
                                        type="text"
                                        value={contactForm.name}
                                        onChange={(e) => {
                                            setContactForm({ ...contactForm, name: e.target.value });
                                            setFieldErrors(p => ({ ...p, name: undefined }));
                                        }}
                                        className={inputCls("name")}
                                        placeholder="Your name"
                                        disabled={isContactSubmitting}
                                    />
                                    {fieldErrors.name && (
                                        <p className="mt-1 text-[11px] text-red-600">{fieldErrors.name}</p>
                                    )}
                                </div>

                                {/* Email */}
                                <div>
                                    <label htmlFor="contact-email" className="label text-[12px]">Email *</label>
                                    <input
                                        id="contact-email"
                                        type="email"
                                        value={contactForm.email}
                                        onChange={(e) => {
                                            setContactForm({ ...contactForm, email: e.target.value });
                                            setFieldErrors(p => ({ ...p, email: undefined }));
                                        }}
                                        className={inputCls("email")}
                                        placeholder="you@company.com"
                                        disabled={isContactSubmitting}
                                    />
                                    {fieldErrors.email && (
                                        <p className="mt-1 text-[11px] text-red-600">{fieldErrors.email}</p>
                                    )}
                                </div>

                                {/* Company (optional) */}
                                <div>
                                    <label htmlFor="contact-company" className="label text-[12px]">Company</label>
                                    <input
                                        id="contact-company"
                                        type="text"
                                        value={contactForm.company}
                                        onChange={(e) => {
                                            setContactForm({ ...contactForm, company: e.target.value });
                                        }}
                                        className={inputCls("company")}
                                        placeholder="Your company"
                                        disabled={isContactSubmitting}
                                    />
                                </div>

                                {/* Message (optional) */}
                                <div>
                                    <label htmlFor="contact-message" className="label text-[12px]">Message</label>
                                    <textarea
                                        id="contact-message"
                                        rows={3}
                                        value={contactForm.message}
                                        onChange={(e) => {
                                            setContactForm({ ...contactForm, message: e.target.value });
                                        }}
                                        className={`${inputCls("message")} resize-none`}
                                        placeholder="Tell us about your needs..."
                                        disabled={isContactSubmitting}
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={isContactSubmitting}
                                    className="w-full flex justify-center items-center gap-2 py-2.5 rounded-md text-[13px] font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-1"
                                >
                                    {isContactSubmitting ? (
                                        <>
                                            <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                                            Sending...
                                        </>
                                    ) : (
                                        <>
                                            <Send size={13} />
                                            Send Message
                                        </>
                                    )}
                                </button>
                            </form>
                        )}
                    </div>

                    <p className="mt-5 text-center text-[12px] text-slate-500">
                        By starting a demo session, you agree to our terms of service.
                    </p>
                </div>
            </div>

        </div>
    );
}
