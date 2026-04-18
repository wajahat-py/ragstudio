"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
    ArrowRight, Search, BarChart2, FlaskConical, ThumbsUp,
    MessageSquare, Shield, Layers, Zap, ChevronRight,
    Database, GitBranch, Cpu, CheckCircle2, XCircle, AlertTriangle,
    Code2, Webhook, Terminal, FileText, BookOpen, Headphones,
    SlidersHorizontal, Eye, Users, Target, Wrench,
} from "lucide-react";

const fadeUp = {
    hidden: { opacity: 0, y: 24 },
    show:   { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as any } },
};
const stagger = (delay = 0.1) => ({ hidden: {}, show: { transition: { staggerChildren: delay } } });

const FEATURE_GROUPS = [
    {
        group: "Build",
        tagline: "Ship a working production AI system",
        cols: "sm:grid-cols-2 lg:grid-cols-4" as const,
        features: [
            { icon: Search,        title: "Find the exact answer, every time",         desc: "Dense vectors + BM25, merged via RRF — catches what pure semantic or keyword search alone misses. Works on messy, real-world documents.",    tag: "Retrieval"   },
            { icon: Cpu,           title: "Ask better questions automatically",         desc: "HyDE + multi-query rewrites vague or ambiguous questions before retrieval. Captures context that a single embedding inevitably misses.",      tag: "Accuracy"    },
            { icon: MessageSquare, title: "Go live on any website in one line of code", desc: "One script tag. No backend plumbing, no integration work — your bot is live in minutes, not days.",                                        tag: "Deployment"  },
            { icon: Shield,        title: "Team Collaboration",                         desc: "Role-based access for your whole team. Owners, admins, members, viewers — everyone works from the same knowledge base.",                    tag: "Teams"       },
        ],
    },
    {
        group: "Debug",
        tagline: "Trace every failure to its root cause",
        cols: "grid-cols-1" as const,
        features: [
            { icon: Layers, title: "See exactly why your AI got it wrong", desc: "Inspect every retrieved chunk, reranked score, query variant, and reranking cutoff behind any response. Not guess — trace. Know the exact step that failed.", tag: "Observability" },
        ],
    },
    {
        group: "Measure",
        tagline: "Know when it's working — with numbers, not feelings",
        cols: "sm:grid-cols-2" as const,
        features: [
            { icon: FlaskConical, title: "Know when your AI is wrong before users do", desc: "Upload ground-truth Q/A pairs, run eval sets, and get retrieval + answer scores you can show clients. Not 'it feels better' — actual numbers.", tag: "Quality"   },
            { icon: BarChart2,    title: "See what's breaking in production",           desc: "Query failures, token costs, top questions, context quality — measured and actionable, not just logged. Know where to fix first.",            tag: "Analytics" },
        ],
    },
    {
        group: "Improve",
        tagline: "Get better over time, not just bigger",
        cols: "sm:grid-cols-2" as const,
        features: [
            { icon: ThumbsUp,  title: "Turn bad answers into better retrieval",    desc: "Every thumbs-down is a retrieval failure worth diagnosing. User reactions become a signal — not just noise.",                               tag: "Improvement" },
            { icon: GitBranch, title: "Roll back when a new prompt breaks things", desc: "Label, compare, and restore system prompt versions without losing what worked. Never ship a regression you can't undo.",                     tag: "Control"     },
        ],
    },
];

const USE_CASES = [
    {
        icon:    Headphones,
        title:   "Customer Support",
        outcome: "Deflect 60–80% of repetitive tickets",
        desc:    "Train your bot on help center docs, FAQs, and product manuals. Customers get instant, accurate answers — your team handles only what matters.",
        items:   ["Instant ticket deflection", "Accurate policy answers", "Hallucination-free responses"],
        accent:  "bg-primary-50 border-primary-100",
        iconBg:  "bg-primary-600",
    },
    {
        icon:    BookOpen,
        title:   "Internal Knowledge Base",
        outcome: "Onboard new hires 3× faster",
        desc:    "Give your team instant access to SOPs, HR policies, engineering runbooks, and internal docs — without digging through Confluence or Notion.",
        items:   ["Instant policy lookups", "Reduces Slack noise", "Always up-to-date answers"],
        accent:  "bg-white border-slate-200",
        iconBg:  "bg-slate-800",
    },
    {
        icon:    FileText,
        title:   "Documentation Q&A",
        outcome: "Cut developer support tickets in half",
        desc:    "Let developers ask questions about your API docs, SDKs, and changelogs in plain English. No more re-reading 200-page manuals.",
        items:   ["Natural language API queries", "Cited, verifiable answers", "Fewer support escalations"],
        accent:  "bg-emerald-50 border-emerald-100",
        iconBg:  "bg-emerald-600",
    },
];

const PIPELINE_STEPS = [
    { n: "01", title: "Upload your documents",   desc: "PDF, DOCX, images, Markdown. GPT-4 Vision handles scanned files. Everything is chunked, embedded, and indexed automatically." },
    { n: "02", title: "Configure retrieval",      desc: "Choose chunking strategy, enable hybrid search, reranking, HyDE, multi-query. Every parameter is visible and tunable." },
    { n: "03", title: "Deploy anywhere",          desc: "Embed on your website with one script tag, or use the API. Your bot is live in minutes, not months." },
];

// ── Live Demo Component ───────────────────────────────────────────────────────

const DEMO_CONVERSATIONS = [
    {
        label: "Refund policy",
        messages: [
            { role: "user",      text: "What is the refund policy for annual subscriptions?" },
            { role: "assistant", text: "Annual subscriptions are eligible for a full refund within 14 days of purchase. After 14 days, no refunds are issued — but your access continues through the end of the billing period.", sources: ["refund-policy.pdf", "billing-faq.pdf"] },
        ],
    },
    {
        label: "Salary info",
        messages: [
            { role: "user",      text: "What is the salary range for senior engineers?" },
            { role: "assistant", text: "I don't have that information in the retrieved portions of this document. The knowledge base doesn't contain compensation data. You may want to contact HR directly.", sources: [], fallback: true },
        ],
    },
    {
        label: "Onboarding",
        messages: [
            { role: "user",      text: "How do I set up two-factor authentication?" },
            { role: "assistant", text: "To enable 2FA: go to Account Settings → Security → Two-Factor Authentication. Click \"Enable\", scan the QR code with your authenticator app, then enter the 6-digit code to confirm.", sources: ["security-guide.pdf"] },
        ],
    },
];

function LiveDemo() {
    const [active, setActive] = useState(0);
    const [step, setStep] = useState(0); // 0 = user msg visible, 1 = typing, 2 = answer visible

    useEffect(() => {
        setStep(0);
        const t1 = setTimeout(() => setStep(1), 600);
        const t2 = setTimeout(() => setStep(2), 1800);
        return () => { clearTimeout(t1); clearTimeout(t2); };
    }, [active]);

    const convo = DEMO_CONVERSATIONS[active];
    const assistant = convo.messages[1] as any;

    return (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            {/* Tab bar */}
            <div className="flex items-center gap-0 border-b border-slate-100 px-4 pt-3">
                {DEMO_CONVERSATIONS.map((c, i) => (
                    <button
                        key={i}
                        onClick={() => setActive(i)}
                        className={`px-4 py-2 text-[12px] font-medium rounded-t-lg transition-colors mr-1 ${
                            active === i
                                ? "bg-slate-50 text-slate-900 border border-slate-200 border-b-white -mb-px"
                                : "text-slate-400 hover:text-slate-600"
                        }`}
                    >
                        {c.label}
                    </button>
                ))}
            </div>

            {/* Chat area */}
            <div className="p-5 space-y-4 min-h-[220px] bg-slate-50">
                {/* User message */}
                <motion.div
                    key={`user-${active}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className="flex justify-end"
                >
                    <div className="bg-primary-600 text-white text-[13px] rounded-2xl rounded-br-sm px-4 py-2.5 max-w-[80%] leading-relaxed">
                        {convo.messages[0].text}
                    </div>
                </motion.div>

                {/* Typing indicator */}
                <AnimatePresence mode="wait">
                    {step === 1 && (
                        <motion.div
                            key="typing"
                            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                            className="flex items-end gap-2"
                        >
                            <div className="w-7 h-7 rounded-full bg-primary-100 flex items-center justify-center shrink-0">
                                <MessageSquare size={12} className="text-primary-600" />
                            </div>
                            <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-3 flex gap-1.5 items-center">
                                {[0, 0.15, 0.3].map((d, i) => (
                                    <motion.span
                                        key={i}
                                        className="w-1.5 h-1.5 rounded-full bg-slate-400"
                                        animate={{ y: [0, -4, 0] }}
                                        transition={{ duration: 0.7, repeat: Infinity, delay: d }}
                                    />
                                ))}
                            </div>
                        </motion.div>
                    )}

                    {step === 2 && (
                        <motion.div
                            key={`answer-${active}`}
                            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                            className="flex items-end gap-2"
                        >
                            <div className="w-7 h-7 rounded-full bg-primary-100 flex items-center justify-center shrink-0">
                                <MessageSquare size={12} className="text-primary-600" />
                            </div>
                            <div className={`border rounded-2xl rounded-bl-sm px-4 py-3 max-w-[85%] ${
                                assistant.fallback
                                    ? "bg-amber-50 border-amber-200"
                                    : "bg-white border-slate-200"
                            }`}>
                                <p className="text-[13px] text-slate-700 leading-relaxed">{assistant.text}</p>
                                {assistant.sources?.length > 0 && (
                                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                                        {assistant.sources.map((s: string, i: number) => (
                                            <span key={i} className="inline-flex items-center gap-1 text-[10px] font-medium bg-primary-50 text-primary-700 border border-primary-100 rounded-full px-2.5 py-0.5">
                                                <FileText size={9} />
                                                {s}
                                            </span>
                                        ))}
                                    </div>
                                )}
                                {assistant.fallback && (
                                    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-600 font-medium">
                                        <AlertTriangle size={11} />
                                        No matching context found — graceful fallback
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Live RAG pipeline · Sources cited · No hallucinations
                </div>
                <span className="text-[11px] text-slate-400">powered by <span className="font-semibold text-slate-600">RAG Studio</span></span>
            </div>
        </div>
    );
}

export default function HomePage() {
    const { status } = useSession();
    const router = useRouter();

    useEffect(() => {
        if (status === "authenticated") router.replace("/dashboard");
    }, [status, router]);

    return (
        <div className="flex flex-col">

            {/* ── HERO ──────────────────────────────────────────────────────── */}
            <section className="bg-slate-950 pt-32 pb-24 relative overflow-hidden">
                <div className="absolute inset-0 opacity-[0.035]" style={{ backgroundImage: `linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)`, backgroundSize: "48px 48px" }} />
                <div className="absolute top-0 left-1/4 w-[600px] h-[400px] rounded-full bg-primary-600/15 blur-3xl pointer-events-none" />
                <div className="absolute bottom-0 right-1/4 w-[400px] h-[300px] rounded-full bg-violet-600/8 blur-3xl pointer-events-none" />

                <div className="mx-auto max-w-6xl px-6 relative">
                    <motion.div initial="hidden" animate="show" variants={stagger(0.12)} className="max-w-3xl">
                        <motion.div variants={fadeUp} className="mb-7">
                            <span className="inline-flex items-center gap-2 rounded border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                Built from real RAG failure patterns · tested on PDFs, DOCX, mixed formats
                            </span>
                        </motion.div>

                        <motion.h1 variants={fadeUp} className="font-heading text-5xl md:text-[64px] font-bold text-white leading-[1.04] tracking-tight mb-6">
                            RAG systems break
                            <br />in production.
                            <br /><span className="text-slate-500 text-4xl md:text-[48px]">Weak retrieval. No evaluation.</span>
                            <br /><span className="text-primary-400">This fixes that.</span>
                        </motion.h1>

                        <motion.p variants={fadeUp} className="text-[17px] text-slate-300 max-w-xl mb-10 leading-relaxed">
                            Retrieval pulls wrong context. Answers go unscored. Failures can&apos;t be traced.
                            These aren&apos;t edge cases — they&apos;re how most RAG systems actually behave
                            in real workloads. RAG Studio was built to fix all three.
                        </motion.p>

                        <motion.div variants={fadeUp} className="flex items-center gap-4 flex-wrap">
                            <Link href="/register" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-6 py-3 rounded-md transition-all text-[14px] shadow-lg shadow-primary-600/25 active:scale-[0.98]">
                                Start fixing your RAG pipeline <ArrowRight size={15} />
                            </Link>
                            <Link href="/features" className="inline-flex items-center gap-2 text-slate-300 hover:text-white border border-slate-700 hover:border-slate-500 font-medium px-6 py-3 rounded-md transition-all text-[14px] active:scale-[0.98]">
                                See how it works <ChevronRight size={14} />
                            </Link>
                        </motion.div>
                    </motion.div>

                    {/* Stats */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.6, duration: 0.5 }}
                        className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-0 border border-slate-800 rounded-xl overflow-hidden max-w-2xl"
                    >
                        {[
                            { val: "~85–90%", label: "answer accuracy across internal eval sets" },
                            { val: "Sub-2s",  label: "response time on optimized pipelines"     },
                            { val: "9",       label: "retrieval strategies"                      },
                            { val: "−70%",    label: "hallucination rate vs. base LLM"          },
                        ].map((stat, i) => (
                            <div key={i} className={`px-5 py-5 ${i < 3 ? "border-r border-slate-800" : ""}`}>
                                <p className="font-heading text-2xl font-bold text-white">{stat.val}</p>
                                <p className="text-[11px] text-slate-500 mt-0.5">{stat.label}</p>
                            </div>
                        ))}
                    </motion.div>
                </div>
            </section>

            {/* ── WHY RAG FAILS ─────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1] border-b border-slate-200">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }} className="mb-14 text-center">
                        <span className="tag mb-4">The real problem</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            Why most RAG systems
                            <br />fail in production.
                        </h2>
                        <p className="mt-4 text-[15px] text-slate-600 max-w-xl mx-auto leading-relaxed">
                            Building a demo that works is easy. Building one that handles real queries reliably — that&apos;s where most teams get stuck.
                        </p>
                    </motion.div>

                    <div className="grid md:grid-cols-3 gap-4 mb-10">
                        {[
                            {
                                icon:  XCircle,
                                color: "text-red-500",
                                bg:    "bg-red-50 border-red-200",
                                iconBg: "bg-red-100 border-red-200",
                                label: "Failure mode 01",
                                title: "Similarity ≠ correctness",
                                desc:  "Vector search ranks chunks by semantic similarity — not by whether they actually answer the question. You get plausible-sounding but factually wrong context passed to the model, and confident wrong answers.",
                                fix:   "Hybrid search + cross-encoder reranking",
                            },
                            {
                                icon:  XCircle,
                                color: "text-red-500",
                                bg:    "bg-red-50 border-red-200",
                                iconBg: "bg-red-100 border-red-200",
                                label: "Failure mode 02",
                                title: "No way to measure if answers are correct",
                                desc:  "There's no feedback loop to measure answer correctness over time. Every prompt tweak is a guess. You can't prove a change helped — or even know when something quietly broke in production.",
                                fix:   "Automated evaluation suite with scored results",
                            },
                            {
                                icon:  XCircle,
                                color: "text-red-500",
                                bg:    "bg-red-50 border-red-200",
                                iconBg: "bg-red-100 border-red-200",
                                label: "Failure mode 03",
                                title: "Debugging in the dark",
                                desc:  "When an answer fails, you can't trace which step broke — chunking, retrieval threshold, reranking cutoff, the prompt. Without an inspector that surfaces every decision, you're always guessing instead of fixing.",
                                fix:   "RAG Inspector — full pipeline traceability",
                            },
                        ].map((f, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.45, delay: i * 0.1 }}
                                className={`border rounded-xl p-6 ${f.bg}`}
                            >
                                <div className={`flex h-9 w-9 items-center justify-center rounded-lg border mb-4 ${f.iconBg}`}>
                                    <f.icon size={16} className={f.color} />
                                </div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-red-400 mb-1">{f.label}</p>
                                <h3 className="font-heading text-[16px] font-bold text-slate-900 mb-2">{f.title}</h3>
                                <p className="text-[13px] text-slate-600 leading-relaxed mb-4">{f.desc}</p>
                                <div className="flex items-center gap-2 text-[12px] font-semibold text-emerald-700">
                                    <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                                    RAG Studio: {f.fix}
                                </div>
                            </motion.div>
                        ))}
                    </div>

                    <motion.div
                        initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.45, delay: 0.3 }}
                        className="bg-slate-950 rounded-xl p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4"
                    >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-900/60 border border-primary-800">
                            <CheckCircle2 size={16} className="text-primary-400" />
                        </div>
                        <div className="flex-1">
                            <p className="text-[13px] font-semibold text-white mb-0.5">RAG Studio is built to fix all three.</p>
                            <p className="text-[12px] text-slate-400">Hybrid retrieval, automated evaluation, and full pipeline inspection — in one platform.</p>
                        </div>
                        <Link href="/register" className="shrink-0 inline-flex items-center gap-1.5 text-[12px] font-semibold text-primary-400 hover:text-primary-300 border border-primary-800 hover:border-primary-600 rounded-md px-4 py-2 transition-all">
                            Start free <ArrowRight size={12} />
                        </Link>
                    </motion.div>
                </div>
            </section>

            {/* ── LIVE DEMO ─────────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1] border-b border-slate-200">
                <div className="content-width-lg">
                    <div className="grid md:grid-cols-2 gap-12 items-center">
                        <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
                            <span className="tag mb-5">Live demo</span>
                            <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 mb-5 tracking-tight">
                                Ask anything.
                                <br />Get cited answers.
                                <br /><span className="text-primary-600">Or an honest "I don't know."</span>
                            </h2>
                            <p className="text-[15px] text-slate-600 leading-relaxed mb-6">
                                Click through the tabs to see three real scenarios: a policy question with sources,
                                a graceful failure when no context exists, and a step-by-step how-to.
                            </p>
                            <ul className="space-y-3">
                                {[
                                    "Every answer links to the source document",
                                    "If it doesn't know, it says so — no hallucinations",
                                    "Inspect the full retrieval pipeline behind any response",
                                ].map((item, i) => (
                                    <li key={i} className="flex items-center gap-2.5 text-[13px] text-slate-600">
                                        <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                        {item}
                                    </li>
                                ))}
                            </ul>
                        </motion.div>

                        <motion.div initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.1 }}>
                            <LiveDemo />
                        </motion.div>
                    </div>
                </div>
            </section>

            {/* ── BEFORE / AFTER ────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1]">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }} className="mb-12">
                        <span className="tag mb-4">The difference</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            Why your current AI setup
                            <br />breaks your users&apos; trust.
                        </h2>
                        <p className="mt-3 text-[15px] text-slate-600 max-w-xl leading-relaxed">
                            The same question. Two very different answers — and only one builds user confidence.
                        </p>
                    </motion.div>

                    <div className="grid md:grid-cols-2 gap-4">
                        {/* Without RAG */}
                        <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}
                            className="bg-white border border-red-200 rounded-xl p-6">
                            <div className="flex items-center gap-2 mb-4">
                                <XCircle size={15} className="text-red-500 shrink-0" />
                                <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-red-500">Without RAG</p>
                            </div>
                            <div className="mb-3 text-[13px] font-medium text-slate-600 bg-slate-50 rounded-lg px-3 py-2.5 border border-slate-200">
                                💬 &nbsp;"What's your refund policy for annual subscriptions?"
                            </div>
                            <div className="bg-red-50 border border-red-100 rounded-lg px-4 py-3 text-[13px] text-slate-600 leading-relaxed">
                                <span className="font-semibold text-red-600">Generic LLM:</span>
                                &nbsp;"Refund policies vary by company. Generally, annual subscriptions may be eligible for a prorated refund within 30 days. You should check the company's terms of service for specific details."
                                <p className="mt-2 text-[11px] text-red-500 font-medium">⚠ Vague. Guessed. Not from your docs. Could be wrong.</p>
                            </div>
                        </motion.div>

                        {/* With RAG */}
                        <motion.div initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.1 }}
                            className="bg-white border border-emerald-200 rounded-xl p-6">
                            <div className="flex items-center gap-2 mb-4">
                                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                                <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-emerald-600">With RAG Studio</p>
                            </div>
                            <div className="mb-3 text-[13px] font-medium text-slate-600 bg-slate-50 rounded-lg px-3 py-2.5 border border-slate-200">
                                💬 &nbsp;"What's your refund policy for annual subscriptions?"
                            </div>
                            <div className="bg-emerald-50 border border-emerald-100 rounded-lg px-4 py-3 text-[13px] text-slate-600 leading-relaxed">
                                <span className="font-semibold text-emerald-700">RAG Studio:</span>
                                &nbsp;"Annual subscriptions are eligible for a full refund within 14 days of purchase. After 14 days, no refunds are issued but your plan remains active until the billing cycle ends."
                                <p className="mt-2 text-[11px] text-emerald-600 font-medium flex items-center gap-1">
                                    <CheckCircle2 size={10} /> Sourced from: <span className="underline underline-offset-2">refund-policy.pdf · page 3</span>
                                </p>
                            </div>
                        </motion.div>
                    </div>

                    {/* Failure handling callout */}
                    <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.45, delay: 0.2 }}
                        className="mt-4 bg-white border border-amber-200 rounded-xl p-6">
                        <div className="flex items-start gap-4">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 border border-amber-200">
                                <AlertTriangle size={15} className="text-amber-600" />
                            </div>
                            <div className="flex-1">
                                <p className="text-[13px] font-bold text-slate-900 mb-1">When it doesn't know — it says so. Not what it guesses.</p>
                                <p className="text-[13px] text-slate-600 leading-relaxed mb-3">
                                    If no relevant context is found, RAG Studio responds with a graceful fallback — not a hallucinated guess.
                                    The RAG Inspector shows exactly why: zero matching chunks retrieved, no context passed to the model.
                                </p>
                                <div className="flex flex-col sm:flex-row gap-3">
                                    <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex-1">
                                        <XCircle size={14} className="text-red-500 mt-0.5 shrink-0" />
                                        <div>
                                            <p className="text-[11px] font-semibold text-red-700 mb-0.5">Generic LLM:</p>
                                            <p className="text-[12px] text-slate-600">"Employee salaries typically range from $60K–$150K depending on level..."</p>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex-1">
                                        <CheckCircle2 size={14} className="text-emerald-600 mt-0.5 shrink-0" />
                                        <div>
                                            <p className="text-[11px] font-semibold text-emerald-700 mb-0.5">RAG Studio:</p>
                                            <p className="text-[12px] text-slate-600">"I don't have compensation data in my knowledge base. Please contact HR directly."</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* ── SYSTEM INTELLIGENCE ───────────────────────────────────────── */}
            <section className="section-pad bg-[#060E1F] relative overflow-hidden">
                <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: `linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)`, backgroundSize: "48px 48px" }} />
                <div className="absolute top-0 right-1/3 w-[500px] h-[300px] rounded-full bg-primary-600/8 blur-3xl pointer-events-none" />

                <div className="content-width-lg relative">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }} className="mb-14 text-center">
                        <span className="inline-flex items-center gap-2 rounded border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400 mb-5">
                            Under the hood
                        </span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-white mt-2 tracking-tight">
                            Debug, evaluate, and improve your AI.
                            <br /><span className="text-primary-400">Not just deploy it.</span>
                        </h2>
                        <p className="mt-4 text-[15px] text-slate-300 max-w-2xl mx-auto leading-relaxed">
                            Four layers of intelligence that work together to give accurate, auditable answers — and the tooling to understand every decision.
                        </p>
                    </motion.div>

                    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
                        {[
                            {
                                icon: Search,
                                step: "01",
                                label: "Retrieval",
                                color: "text-blue-400",
                                bgColor: "bg-blue-500/10 border-blue-500/20",
                                title: "Hybrid Search",
                                desc: "Stop missing critical answers buried in your docs. Dense embeddings catch meaning; BM25 catches exact terms. RRF merges both — so neither wins alone.",
                                tech: "OpenAI text-embedding-3-small + BM25 + RRF",
                            },
                            {
                                icon: SlidersHorizontal,
                                step: "02",
                                label: "Ranking",
                                color: "text-violet-400",
                                bgColor: "bg-violet-500/10 border-violet-500/20",
                                title: "Neural Re-ranking",
                                desc: "Vector similarity ≠ actual relevance. A cross-encoder re-scores every retrieved chunk against your exact query — putting the right context first.",
                                tech: "BAAI/bge-reranker cross-encoder",
                            },
                            {
                                icon: Cpu,
                                step: "03",
                                label: "Generation",
                                color: "text-emerald-400",
                                bgColor: "bg-emerald-500/10 border-emerald-500/20",
                                title: "Query Expansion",
                                desc: "Vague questions return empty results. HyDE generates a hypothetical answer to embed; multi-query creates 4 paraphrase variants. Both capture what a single query misses.",
                                tech: "HyDE + multi-query · GPT-4o / 4o-mini",
                            },
                            {
                                icon: FlaskConical,
                                step: "04",
                                label: "Evaluation",
                                color: "text-amber-400",
                                bgColor: "bg-amber-500/10 border-amber-500/20",
                                title: "Automated Scoring",
                                desc: "Guessing if your AI got better is not a strategy. Upload ground-truth Q/A pairs, run eval sets, and get retrieval + answer scores you can show — and act on.",
                                tech: "Cosine similarity · retrieval hit-rate",
                            },
                        ].map((stage, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true, margin: "-40px" }}
                                transition={{ duration: 0.45, delay: i * 0.08 }}
                                className="bg-slate-900 border border-slate-800 rounded-xl p-6 hover:border-primary-800/60 hover:shadow-[0_0_32px_rgba(99,102,241,0.1)] transition-all duration-300"
                            >
                                <div className="flex items-center justify-between mb-4">
                                    <div className={`flex h-9 w-9 items-center justify-center rounded-lg border ${stage.bgColor}`}>
                                        <stage.icon size={15} className={stage.color} />
                                    </div>
                                    <span className="text-[11px] font-bold text-slate-600">{stage.step}</span>
                                </div>
                                <p className={`text-[10px] font-bold uppercase tracking-[0.1em] mb-1 ${stage.color}`}>{stage.label}</p>
                                <h3 className="font-heading text-[15px] font-bold text-white mb-2">{stage.title}</h3>
                                <p className="text-[12px] text-slate-300 leading-relaxed mb-3">{stage.desc}</p>
                                <p className="text-[10px] font-mono text-slate-600 bg-slate-800 rounded px-2 py-1 leading-relaxed">{stage.tech}</p>
                            </motion.div>
                        ))}
                    </div>

                    {/* Inspector callout */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.45, delay: 0.3 }}
                        className="mt-6 bg-slate-900 border border-primary-900 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4"
                    >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-900/60 border border-primary-800">
                            <Eye size={16} className="text-primary-400" />
                        </div>
                        <div className="flex-1">
                            <p className="text-[13px] font-semibold text-white mb-0.5">RAG Inspector — see every decision</p>
                            <p className="text-[12px] text-slate-300">Click any response and inspect the full pipeline: rewritten query, query variants, retrieved chunks with scores, reranked order. Know exactly why a bad answer happened.</p>
                        </div>
                        <Link href="/register" className="shrink-0 inline-flex items-center gap-1.5 text-[12px] font-semibold text-primary-400 hover:text-primary-300 border border-primary-800 hover:border-primary-600 rounded-md px-4 py-2 transition-all">
                            Try it free <ArrowRight size={12} />
                        </Link>
                    </motion.div>
                </div>
            </section>

            {/* ── HOW IT WORKS ──────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1] border-y border-slate-200">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }} className="mb-14">
                        <span className="tag mb-4">How it works</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            From documents to deployed bot
                            <br />in three steps.
                        </h2>
                    </motion.div>

                    <div className="grid md:grid-cols-3 gap-4">
                        {PIPELINE_STEPS.map((step, i) => (
                            <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ duration: 0.45, delay: i * 0.1 }}
                                className="relative bg-white border border-slate-200 rounded-xl p-7 hover:border-primary-200 hover:shadow-sm transition-all">
                                <div className="font-heading text-4xl font-bold text-slate-200 mb-4 select-none">{step.n}</div>
                                <h3 className="font-heading text-[16px] font-bold text-slate-900 mb-2">{step.title}</h3>
                                <p className="text-[13px] text-slate-600 leading-relaxed">{step.desc}</p>
                                {i < 2 && (
                                    <div className="hidden md:flex absolute top-1/2 -right-5 w-8 h-8 items-center justify-center rounded-full bg-[#F7F6F1] border border-slate-200 z-10">
                                        <ChevronRight size={14} className="text-slate-400" />
                                    </div>
                                )}
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── ACCURACY PROOF ────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1]">
                <div className="content-width-lg">
                    <div className="grid md:grid-cols-2 gap-10 items-center">
                        <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
                            <span className="tag mb-5">Measurable results</span>
                            <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 mb-5 tracking-tight">
                                Know when your AI
                                <br />is wrong — before
                                <br />your users do.
                            </h2>
                            <p className="text-[15px] text-slate-600 leading-relaxed mb-6">
                                Upload ground-truth Q/A pairs and run automated evaluation sets against your real knowledge base. Get retrieval hit-rate and answer similarity scores you can show to stakeholders — not just "it feels better."
                            </p>
                            <Link href="/register" className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold px-6 py-3 rounded-md transition-all text-[14px] active:scale-[0.98]">
                                Run your first eval free <ArrowRight size={14} />
                            </Link>
                        </motion.div>

                        <motion.div initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.1 }}
                            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                            <div className="flex items-center justify-between mb-2">
                                <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-slate-500">Evaluation run · 50 test queries</p>
                                <span className="text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full px-2 py-0.5 font-semibold">Passed</span>
                            </div>
                            {[
                                { label: "Retrieval hit rate",     value: 94, color: "bg-primary-500" },
                                { label: "Answer relevance score", value: 89, color: "bg-emerald-500" },
                                { label: "Citation accuracy",      value: 97, color: "bg-primary-400" },
                                { label: "Hallucination rate",     value: 0,  color: "bg-slate-300", invert: true },
                            ].map((m, i) => (
                                <div key={i}>
                                    <div className="flex items-center justify-between mb-1.5">
                                        <p className="text-[12px] font-medium text-slate-700">{m.label}</p>
                                        <p className={`text-[12px] font-bold ${m.invert ? "text-emerald-600" : "text-slate-900"}`}>
                                            {m.invert ? "0%" : `${m.value}%`}
                                        </p>
                                    </div>
                                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                        <motion.div
                                            className={`h-full rounded-full ${m.invert ? "bg-emerald-400" : m.color}`}
                                            initial={{ width: 0 }}
                                            whileInView={{ width: m.invert ? "2%" : `${m.value}%` }}
                                            viewport={{ once: true }}
                                            transition={{ duration: 0.8, delay: i * 0.1, ease: "easeOut" }}
                                        />
                                    </div>
                                </div>
                            ))}
                            <p className="text-[11px] text-slate-500 pt-1">Internal evaluation · customer support knowledge base · 50 ground-truth Q/A pairs</p>
                        </motion.div>
                    </div>

                    {/* Proof of work */}
                    <motion.div
                        initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.45, delay: 0.2 }}
                        className="mt-8 bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center gap-4"
                    >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 border border-slate-200">
                            <Database size={15} className="text-slate-600" />
                        </div>
                        <div className="flex-1">
                            <p className="text-[13px] font-semibold text-slate-900 mb-0.5">Tested on real-world, mixed-format document sets</p>
                            <p className="text-[12px] text-slate-600 leading-relaxed">
                                Evaluated across multi-document pipelines — PDFs, DOCX, plain text, and scanned images via GPT-4o Vision. Designed for production workloads, not curated demo datasets.
                            </p>
                        </div>
                    </motion.div>
                </div>
            </section>

            {/* ── FEATURES GRID ─────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1] border-y border-slate-200">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }} className="mb-14">
                        <span className="tag mb-4">Capabilities</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            A system lifecycle,
                            <br />not a feature catalog.
                        </h2>
                        <p className="mt-4 text-[15px] text-slate-600 max-w-xl leading-relaxed">
                            Every capability maps to a phase: build a working system, debug failures, measure quality, and improve over time. Not a chatbot wrapper — a complete retrieval engineering platform.
                        </p>
                    </motion.div>

                    <div className="space-y-10">
                        {FEATURE_GROUPS.map((group, gi) => (
                            <motion.div key={gi} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.45, delay: gi * 0.05 }}>
                                <div className="flex items-center gap-3 mb-4">
                                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary-600 border border-primary-200 bg-primary-50 rounded px-2.5 py-1">{group.group}</span>
                                    <p className="text-[12px] text-slate-500">{group.tagline}</p>
                                </div>
                                <div className={`grid gap-3 ${group.cols}`}>
                                    {group.features.map((f, i) => (
                                        <div key={i} className={`group border rounded-xl p-6 hover:border-primary-200 hover:bg-primary-50/30 transition-all cursor-default ${group.group === "Debug" ? "border-primary-200 bg-primary-50/20" : "border-slate-200 bg-white"}`}>
                                            <div className="flex items-center justify-between mb-4">
                                                <div className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${group.group === "Debug" ? "bg-primary-100" : "bg-slate-100 group-hover:bg-primary-100"}`}>
                                                    <f.icon size={16} className={`transition-colors ${group.group === "Debug" ? "text-primary-700" : "text-slate-600 group-hover:text-primary-700"}`} />
                                                </div>
                                                <span className={`text-[10px] font-bold uppercase tracking-[0.1em] border rounded px-2 py-0.5 transition-colors ${group.group === "Debug" ? "border-primary-200 text-primary-600 bg-primary-50" : "text-slate-500 border-slate-200 group-hover:border-primary-200 group-hover:text-primary-600"}`}>
                                                    {f.tag}
                                                </span>
                                            </div>
                                            <h3 className="font-heading text-[15px] font-bold text-slate-900 mb-2">{f.title}</h3>
                                            <p className="text-[13px] text-slate-600 leading-relaxed">{f.desc}</p>
                                        </div>
                                    ))}
                                </div>
                            </motion.div>
                        ))}
                    </div>

                    <div className="mt-10 text-center">
                        <Link href="/features" className="inline-flex items-center gap-2 text-[13px] font-semibold text-primary-600 hover:text-primary-700 transition-colors">
                            Explore all features <ArrowRight size={14} />
                        </Link>
                    </div>
                </div>
            </section>

            {/* ── RAG INSPECTOR SPOTLIGHT ───────────────────────────────────── */}
            <section className="section-pad bg-slate-900 relative overflow-hidden border-b border-slate-800">
                <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: `linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)`, backgroundSize: "48px 48px" }} />
                <div className="absolute top-0 left-1/3 w-[500px] h-[300px] rounded-full bg-primary-600/10 blur-3xl pointer-events-none" />

                <div className="content-width-lg relative">
                    <div className="grid md:grid-cols-2 gap-12 items-center">
                        <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
                            <span className="inline-flex items-center gap-2 rounded border border-primary-800 bg-primary-900/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-primary-400 mb-6">
                                <Eye size={11} /> Killer differentiator
                            </span>
                            <h2 className="font-heading text-3xl md:text-4xl font-bold text-white mt-2 mb-5 tracking-tight">
                                See exactly why your AI
                                <br />gave a wrong answer.
                                <br /><span className="text-primary-400">Not your best guess.</span>
                            </h2>
                            <p className="text-[15px] text-slate-300 leading-relaxed mb-8">
                                The RAG Inspector exposes the full pipeline behind every response —
                                the rewritten query, every variant generated, which chunks were retrieved and why,
                                how they were re-ranked, and what the model actually saw.
                                90% of tools don&apos;t give you this.
                            </p>
                            <div className="space-y-3">
                                {[
                                    { label: "Retrieved chunks with scores", desc: "See every chunk that was pulled — with its vector and BM25 score, before and after reranking." },
                                    { label: "Query variants",               desc: "Inspect the HyDE hypothesis and multi-query paraphrases generated from the original question." },
                                    { label: "Post-rerank ordering",         desc: "Understand exactly which chunks made it into context — and why others were cut." },
                                    { label: "Context quality signal",       desc: "High / low / none — so you know instantly whether retrieval succeeded before reading the answer." },
                                ].map((item, i) => (
                                    <div key={i} className="flex items-start gap-3">
                                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary-900/60 border border-primary-800 mt-0.5">
                                            <CheckCircle2 size={13} className="text-primary-400" />
                                        </div>
                                        <div>
                                            <p className="text-[13px] font-semibold text-white">{item.label}</p>
                                            <p className="text-[12px] text-slate-400 leading-relaxed">{item.desc}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-8">
                                <Link href="/register" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-6 py-3 rounded-md transition-all text-[14px] shadow-lg shadow-primary-600/20 active:scale-[0.98]">
                                    Try the Inspector free <ArrowRight size={15} />
                                </Link>
                            </div>
                        </motion.div>

                        <motion.div initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.1 }}>
                            <div className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden">
                                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
                                    <div className="flex items-center gap-2">
                                        <Eye size={13} className="text-primary-400" />
                                        <span className="text-[11px] font-semibold text-slate-300">RAG Inspector</span>
                                    </div>
                                    <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded px-2 py-0.5 font-semibold">Low context quality</span>
                                </div>
                                <div className="p-4 space-y-3">
                                    <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-3">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500 mb-2">Query rewrite</p>
                                        <p className="text-[12px] text-slate-300 font-mono">"What is the refund policy for annual subscriptions?"</p>
                                        <p className="text-[10px] text-slate-500 mt-1.5">→ HyDE hypothesis generated · 4 multi-query variants</p>
                                    </div>
                                    <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-3">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500 mb-2">Retrieved chunks · post-rerank</p>
                                        <div className="space-y-1.5">
                                            {[
                                                { rank: 1, file: "refund-policy.pdf · p.3", score: "0.94", good: true  },
                                                { rank: 2, file: "billing-faq.pdf · p.1",   score: "0.81", good: true  },
                                                { rank: 3, file: "terms.pdf · p.12",        score: "0.42", good: false },
                                            ].map((chunk, i) => (
                                                <div key={i} className={`flex items-center justify-between text-[11px] rounded px-2.5 py-1.5 ${chunk.good ? "bg-emerald-900/20 border border-emerald-800/30" : "bg-slate-700/30 border border-slate-700/30 opacity-50"}`}>
                                                    <span className="text-slate-400 font-mono">#{chunk.rank} {chunk.file}</span>
                                                    <span className={`font-bold font-mono ${chunk.good ? "text-emerald-400" : "text-slate-500"}`}>{chunk.score}</span>
                                                </div>
                                            ))}
                                        </div>
                                        <p className="text-[10px] text-slate-600 mt-2">Chunk #3 cut — below rerank threshold (0.50)</p>
                                    </div>
                                    <div className="bg-slate-800/60 border border-slate-700/60 rounded-lg p-3">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500 mb-1.5">Context passed to model</p>
                                        <p className="text-[11px] text-slate-400 font-mono">2 chunks · 847 tokens · High quality ✓</p>
                                    </div>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </section>

            {/* ── FOR DEVELOPERS ────────────────────────────────────────────── */}
            <section className="section-pad bg-[#060E1F] relative overflow-hidden">
                <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: `linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)`, backgroundSize: "48px 48px" }} />

                <div className="content-width-lg relative">
                    <div className="grid md:grid-cols-2 gap-12 items-center">
                        <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
                            <span className="inline-flex items-center gap-2 rounded border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400 mb-6">
                                <Code2 size={11} className="text-slate-500" />
                                For developers
                            </span>
                            <h2 className="font-heading text-3xl md:text-4xl font-bold text-white mt-2 mb-5 tracking-tight">
                                Built like infrastructure.
                                <br /><span className="text-primary-400">Not like a demo.</span>
                            </h2>
                            <p className="text-[15px] text-slate-300 leading-relaxed mb-8">
                                Every feature is accessible via REST API. Deploy as an embeddable widget, integrate into your stack,
                                or build your own UI on top. Full control, no lock-in.
                            </p>
                            <div className="space-y-3">
                                {[
                                    { icon: Terminal,  label: "REST API",               desc: "Full CRUD + streaming chat endpoints. JWT-authenticated. OpenAPI spec included." },
                                    { icon: Code2,     label: "Embeddable widget",       desc: "One <script> tag. Drop into any HTML page, React app, or CMS. Zero config required." },
                                    { icon: Webhook,   label: "Webhooks & event hooks",  desc: "Document status, chat events, eval completions. Build automation on top." },
                                    { icon: Shield,    label: "Public token rotation",   desc: "Rotate your widget's public token any time. Old embeds invalidate instantly." },
                                ].map((item, i) => (
                                    <div key={i} className="flex items-start gap-3">
                                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 border border-slate-700 mt-0.5">
                                            <item.icon size={13} className="text-slate-400" />
                                        </div>
                                        <div>
                                            <p className="text-[13px] font-semibold text-white">{item.label}</p>
                                            <p className="text-[12px] text-slate-400 leading-relaxed">{item.desc}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </motion.div>

                        <motion.div initial={{ opacity: 0, x: 20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.1 }}>
                            {/* Code snippet */}
                            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                                <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-800">
                                    <div className="w-3 h-3 rounded-full bg-red-500/60" />
                                    <div className="w-3 h-3 rounded-full bg-amber-500/60" />
                                    <div className="w-3 h-3 rounded-full bg-emerald-500/60" />
                                    <span className="ml-2 text-[11px] text-slate-500 font-mono">embed.html</span>
                                </div>
                                <pre className="p-5 text-[12px] font-mono leading-relaxed overflow-x-auto">
<code><span className="text-slate-500">{"<!-- Add to any page -->"}</span>{"\n"}<span className="text-blue-400">{"<script"}</span>{"\n  "}<span className="text-emerald-400">{"src"}</span><span className="text-slate-400">{"="}</span><span className="text-amber-300">{"\"https://yourapp.com/widget.js\""}</span>{"\n  "}<span className="text-emerald-400">{"data-chatbot-token"}</span><span className="text-slate-400">{"="}</span><span className="text-amber-300">{"\"your-public-token\""}</span>{"\n"}<span className="text-blue-400">{"></script>"}</span>{"\n\n"}<span className="text-slate-500">{"/* That's it. Bot is live. */"}</span></code>
                                </pre>
                                <div className="px-5 pb-4 pt-1 border-t border-slate-800 mt-1">
                                    <p className="text-[11px] text-slate-500">Works in any HTML page · React · Vue · Next.js · WordPress</p>
                                </div>
                            </div>

                            {/* API endpoint preview */}
                            <div className="mt-3 bg-slate-900 border border-slate-800 rounded-xl p-4">
                                <p className="text-[11px] font-mono text-slate-500 mb-3">Streaming chat API</p>
                                <div className="space-y-1.5">
                                    {[
                                        { method: "POST", path: "/api/projects/:id/sessions/:sid/chat/", color: "text-emerald-400" },
                                        { method: "GET",  path: "/api/projects/:id/documents/",          color: "text-blue-400"   },
                                        { method: "POST", path: "/api/projects/:id/eval-sets/:sid/runs/", color: "text-emerald-400" },
                                        { method: "POST", path: "/api/projects/:id/rotate-token/",       color: "text-amber-400"  },
                                    ].map((ep, i) => (
                                        <div key={i} className="flex items-center gap-3">
                                            <span className={`text-[10px] font-bold font-mono w-10 shrink-0 ${ep.color}`}>{ep.method}</span>
                                            <span className="text-[11px] font-mono text-slate-400 truncate">{ep.path}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </motion.div>
                    </div>
                </div>
            </section>

            {/* ── WHO THIS IS FOR ───────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1] border-y border-slate-200">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }} className="mb-14 text-center">
                        <span className="tag mb-4">Who this is for</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            Built for teams running
                            <br />production AI. Not demos.
                        </h2>
                    </motion.div>

                    <div className="grid md:grid-cols-3 gap-4">
                        {[
                            {
                                icon:  Target,
                                iconBg: "bg-primary-600",
                                label: "SaaS Founders",
                                title: "Add AI features your users will actually trust",
                                desc:  "Building AI into your product means your users will notice every wrong answer. RAG Studio gives you the evaluation and debugging tools to ship with confidence — not just fingers crossed.",
                                items: ["Measure answer quality before launch", "Cited responses users can verify", "Embeddable in any stack via API or widget"],
                            },
                            {
                                icon:  Headphones,
                                iconBg: "bg-slate-800",
                                label: "Support Teams",
                                title: "Deflect 60–80% of tickets without lying to users",
                                desc:  "Generic LLMs hallucinate policy details. RAG Studio answers only from your docs — and says \"I don't know\" when it can't. No wrong answers, no angry customers.",
                                items: ["Answers grounded in your actual docs", "Graceful fallback on out-of-scope questions", "Reduces queue without adding risk"],
                            },
                            {
                                icon:  Wrench,
                                iconBg: "bg-emerald-600",
                                label: "AI Engineers",
                                title: "Build RAG systems you can explain and improve",
                                desc:  "You know the theory. What you need is the infrastructure — hybrid retrieval, reranking, evaluation pipelines, and debugging tools — already built and ready to tune.",
                                items: ["Full control over every retrieval parameter", "Pipeline-level traceability via RAG Inspector", "REST API for custom integrations"],
                            },
                        ].map((persona, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.45, delay: i * 0.1 }}
                                className="bg-white border border-slate-200 rounded-xl p-7 hover:border-primary-200 hover:shadow-sm transition-all"
                            >
                                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${persona.iconBg} mb-4`}>
                                    <persona.icon size={15} className="text-white" />
                                </div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500 mb-1">{persona.label}</p>
                                <h3 className="font-heading text-[16px] font-bold text-slate-900 mb-3 leading-snug">{persona.title}</h3>
                                <p className="text-[13px] text-slate-600 leading-relaxed mb-5">{persona.desc}</p>
                                <ul className="space-y-2">
                                    {persona.items.map((item, j) => (
                                        <li key={j} className="flex items-center gap-2 text-[12px] text-slate-600">
                                            <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── USE CASES ─────────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1] border-y border-slate-200">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }} className="mb-14">
                        <span className="tag mb-4">Use cases</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            Real deployments,
                            <br />not just experiments.
                        </h2>
                        <p className="mt-3 text-[15px] text-slate-600 max-w-xl leading-relaxed">
                            Pick your use case and ship a working, evaluated bot in under an hour.
                        </p>
                    </motion.div>

                    <div className="grid md:grid-cols-3 gap-4">
                        {USE_CASES.map((uc, i) => (
                            <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.45, delay: i * 0.1 }}
                                className={`border rounded-xl p-7 ${uc.accent}`}>
                                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${uc.iconBg} mb-4`}>
                                    <uc.icon size={16} className="text-white" />
                                </div>
                                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 mb-1">{uc.title}</p>
                                <h3 className="font-heading text-[17px] font-bold text-slate-900 mb-3 leading-snug">{uc.outcome}</h3>
                                <p className="text-[13px] text-slate-600 leading-relaxed mb-5">{uc.desc}</p>
                                <ul className="space-y-2">
                                    {uc.items.map((item, j) => (
                                        <li key={j} className="flex items-center gap-2 text-[12px] text-slate-600">
                                            <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── PRICING TEASER ────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1]">
                <div className="content-width">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }} className="text-center mb-12">
                        <span className="tag mb-4">Pricing</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            Start free. Scale when ready.
                        </h2>
                    </motion.div>

                    <div className="grid md:grid-cols-2 gap-4 max-w-2xl mx-auto">
                        {[
                            { name: "Experiment",  label: "Free",  price: "$0",  period: "",    builtFor: "Best for founders and engineers prototyping their first production RAG system.", desc: "Full retrieval features — hybrid search, reranking, evaluation, RAG Inspector. Not a stripped demo.",                     items: ["3 projects · all features",  "Hybrid search + reranking",              "Evaluation suite + RAG Inspector"],           cta: "Start experimenting free",      href: "/register?plan=free", highlight: false },
                            { name: "Production",  label: "Pro",   price: "$29", period: "/mo", builtFor: "Best for teams running live AI systems who need scale, seats, and support.",     desc: "For teams shipping real workloads. Analytics, team seats, priority support.",                                                    items: ["Unlimited projects",          "5 team seats + priority support",        "Advanced analytics + all features"],          cta: "Ship to production",            href: "/register?plan=pro",  highlight: true  },
                        ].map((plan, i) => (
                            <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.45, delay: i * 0.1 }}
                                className={`rounded-xl p-7 ${plan.highlight ? "bg-slate-900 border border-slate-700" : "bg-white border border-slate-200"}`}>
                                <div className="mb-5">
                                    <div className="flex items-center gap-2 mb-2">
                                        <p className={`text-[13px] font-bold tracking-tight ${plan.highlight ? "text-white" : "text-slate-900"}`}>{plan.name}</p>
                                        <span className={`text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded ${plan.highlight ? "bg-primary-900/60 text-primary-400 border border-primary-800" : "bg-slate-100 text-slate-500 border border-slate-200"}`}>{plan.label}</span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className={`font-heading text-4xl font-bold ${plan.highlight ? "text-white" : "text-slate-900"}`}>{plan.price}</span>
                                        {plan.period && <span className="text-slate-600 text-sm">{plan.period}</span>}
                                    </div>
                                    <p className={`mt-2 text-[12px] font-semibold ${plan.highlight ? "text-primary-400/80" : "text-primary-600"}`}>
                                        {plan.builtFor}
                                    </p>
                                    <p className={`mt-1.5 text-[12px] ${plan.highlight ? "text-slate-400" : "text-slate-500"}`}>{plan.desc}</p>
                                </div>
                                <ul className="space-y-2 mb-6">
                                    {plan.items.map((item, j) => (
                                        <li key={j} className={`flex items-center gap-2 text-[13px] ${plan.highlight ? "text-slate-300" : "text-slate-600"}`}>
                                            <CheckCircle2 size={13} className={plan.highlight ? "text-primary-400" : "text-emerald-600"} />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                                <Link href={plan.href} className={`block text-center font-semibold py-2.5 rounded-md text-[13px] transition-all ${plan.highlight ? "bg-primary-600 hover:bg-primary-700 text-white" : "bg-slate-900 hover:bg-slate-800 text-white"}`}>
                                    {plan.cta}
                                </Link>
                            </motion.div>
                        ))}
                    </div>

                    <p className="text-center mt-6 text-[13px] text-slate-500">
                        Need more?{" "}
                        <Link href="/pricing" className="text-primary-600 font-medium hover:underline underline-offset-2">See all plans including Enterprise →</Link>
                    </p>
                </div>
            </section>

            {/* ── FINAL CTA ─────────────────────────────────────────────────── */}
            <section className="bg-slate-950 py-24">
                <div className="content-width text-center">
                    <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
                        <h2 className="font-heading text-4xl md:text-5xl font-bold text-white tracking-tight mb-5">
                            Build a RAG system
                            <br /><span className="text-primary-400">that actually works.</span>
                        </h2>
                        <p className="text-[16px] text-slate-300 mb-10 max-w-lg mx-auto leading-relaxed">
                            Upload your docs. Inspect every retrieval decision. Run evaluation sets against ground truth.
                            Debug failures before your users find them — free plan, no credit card needed.
                        </p>
                        <div className="flex items-center justify-center gap-4 flex-wrap">
                            <Link href="/register" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-7 py-3.5 rounded-md transition-all text-[14px] shadow-lg shadow-primary-600/20 active:scale-[0.98]">
                                Start fixing your RAG pipeline <ArrowRight size={15} />
                            </Link>
                            <Link href="/pricing" className="inline-flex items-center gap-2 text-slate-400 hover:text-white font-medium px-7 py-3.5 text-[14px] transition-colors">
                                View pricing <ChevronRight size={14} />
                            </Link>
                        </div>
                    </motion.div>
                </div>
            </section>

        </div>
    );
}
