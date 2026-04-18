"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
    Search, Layers, FlaskConical, BarChart2, ThumbsUp, GitBranch,
    MessageSquare, Shield, Cpu, ArrowRight,
    CheckCircle2, ScanSearch, Brain, Bug, RefreshCw, Users,
    Code2, FileText, ChevronRight, Database, Zap,
} from "lucide-react";

const fadeUp = {
    hidden: { opacity: 0, y: 20 },
    show:   { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
};
const stagger = (d = 0.08) => ({ hidden: {}, show: { transition: { staggerChildren: d } } });

const DEEP_FEATURES = [
    {
        icon: Search, label: "Retrieval", inverse: false,
        title: "Relevant answers get buried. This makes sure they don't.",
        desc: "Pure vector search ranks by similarity — not by whether a chunk actually answers the question. BM25 catches exact terms that embeddings miss. RRF merges both into one ranked list so the right context reaches the model, not just the closest-sounding one.",
        bullets: ["text-embedding-3-small via LlamaIndex", "rank_bm25 keyword retrieval", "Reciprocal Rank Fusion (RRF) merging", "Dual-threshold score filtering"],
    },
    {
        icon: Brain, label: "Query expansion", inverse: true,
        title: "Your queries are weak. This rewrites them so retrieval actually works.",
        desc: "A vague or ambiguous query returns empty results — or worse, confidently wrong ones. HyDE generates a hypothetical answer to improve semantic matching. Multi-query creates 4 paraphrase variants and deduplicates. Both run simultaneously so nothing gets missed.",
        bullets: ["Hypothetical Document Embeddings (HyDE)", "4-variant multi-query paraphrasing", "Automatic context-aware query rewriting", "Chat history contextualization"],
    },
    {
        icon: Layers, label: "Reranking", inverse: false,
        title: "Similar doesn't mean correct. This ranks what actually answers the question.",
        desc: "Vector similarity gets you close — but the most semantically similar chunk is often not the one that answers the query. A cross-encoder re-scores every retrieved chunk against your exact question, promoting what's actually relevant and cutting what's just nearby.",
        bullets: ["BAAI/bge-reranker-base neural reranker", "Cross-encoder scoring architecture", "Configurable per project", "Works with or without hybrid search"],
    },
    {
        icon: Bug, label: "Observability", inverse: true,
        title: "See exactly why your AI gave a wrong answer.",
        desc: "Every response includes a debug panel exposing the full retrieval chain: query variants generated, which chunks were pulled with their scores, how they were re-ranked, and what made it into LLM context. 90% of tools don't give you this — you're expected to guess.",
        bullets: ["Query rewrite + HyDE hypothesis visible", "Retrieved chunks with vector & BM25 scores", "Post-reranking order + cutoff reason", "Context quality signal (high / low / none)"],
    },
    {
        icon: FlaskConical, label: "Evaluation", inverse: false,
        title: "Stop guessing if it got better. Now you'll know.",
        desc: "Every prompt tweak is a guess without ground-truth evaluation. Upload expected Q/A pairs, run automated eval sets, and get retrieval hit-rate and answer similarity scores you can show — not 'it feels better', but actual numbers across your real knowledge base.",
        bullets: ["Ground-truth Q/A evaluation sets", "Retrieval hit-rate scoring", "Answer similarity via embedding cosine", "Per-case results with latency"],
    },
    {
        icon: BarChart2, label: "Analytics", inverse: true,
        title: "Find out what's failing — before your users do.",
        desc: "Query failures, context quality breakdowns, token costs, top unanswered questions — all measured and surfaced. Not just logged. Know exactly where to fix first instead of waiting for complaints.",
        bullets: ["30-day query volume chart", "Context quality breakdown", "Top 10 most-asked questions", "Token usage (input + output)"],
    },
];

const MORE = [
    { icon: RefreshCw,  title: "Says 'I don't know' instead of hallucinating", desc: "When no relevant context is found, the system responds with a graceful fallback — not a confident wrong answer that damages user trust." },
    { icon: ThumbsUp,   title: "Turn bad answers into a training signal",   desc: "Every thumbs-down is a retrieval failure worth diagnosing. User reactions are persisted and surfaced in analytics — not discarded." },
    { icon: GitBranch,  title: "Roll back when a new prompt breaks things", desc: "Save, label, and restore system prompt versions. Never ship a regression you can't undo in 30 seconds." },
    { icon: FileText,   title: "Works with any document you throw at it",   desc: "PDF, DOCX, TXT, MD, and scanned images. GPT-4o Vision handles documents that text parsers can't — tested on mixed-format real-world datasets." },
    { icon: Code2,      title: "Go live on any site with one line of code", desc: "Single script tag. No backend plumbing, no auth required. Fully styled and ready for real usage out of the box." },
    { icon: ScanSearch, title: "Tune how documents are split per project",  desc: "Sentence, recursive, sentence window, parent document — four chunking strategies, configurable per project. Not a fixed default." },
];

const PIPELINE = [
    { step: "Query",    items: ["Context rewriting", "HyDE generation", "Multi-query variants"] },
    { step: "Retrieve", items: ["Vector search", "BM25 keyword search", "RRF fusion"] },
    { step: "Rerank",   items: ["Cross-encoder score", "Threshold filtering", "Top-K selection"] },
    { step: "Generate", items: ["System prompt + ctx", "Stream to client", "Token tracking"] },
];

export default function FeaturesPage() {
    return (
        <div className="flex flex-col">

            {/* Hero */}
            <section className="bg-slate-950 pt-32 pb-24 relative overflow-hidden">
                <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)", backgroundSize: "48px 48px" }} />
                <div className="mx-auto max-w-6xl px-6 relative">
                    <motion.div initial="hidden" animate="show" variants={stagger(0.12)}>
                        <motion.div variants={fadeUp} className="mb-6">
                            <span className="inline-flex items-center gap-2 rounded border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                                <Cpu size={11} /> Platform features
                            </span>
                        </motion.div>
                        <motion.h1 variants={fadeUp} className="font-heading text-5xl md:text-6xl font-bold text-white leading-[1.06] tracking-tight mb-6 max-w-3xl">
                            Most tools add features.
                            <br /><span className="text-primary-400">This fixes failures.</span>
                        </motion.h1>
                        <motion.p variants={fadeUp} className="text-[16px] text-slate-300 max-w-xl mb-6 leading-relaxed">
                            Most RAG systems fail for the same reasons: weak retrieval, no evaluation, and no way to debug what went wrong. This fixes that.
                        </motion.p>
                        <motion.div variants={fadeUp} className="flex items-center gap-2 mb-8">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <p className="text-[12px] text-slate-400">Built after debugging real RAG failures in production pipelines — not invented from a spec.</p>
                        </motion.div>
                        <motion.div variants={fadeUp} className="flex items-center gap-4 flex-wrap">
                            <Link href="/register" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-6 py-3 rounded-md transition-all text-[14px]">
                                Start fixing your RAG pipeline <ArrowRight size={14} />
                            </Link>
                            <Link href="/pricing" className="inline-flex items-center gap-2 text-slate-400 hover:text-white font-medium text-[14px] transition-colors">
                                View pricing <ChevronRight size={14} />
                            </Link>
                        </motion.div>
                    </motion.div>
                </div>
            </section>

            {/* Pipeline bar */}
            <section className="bg-white border-b border-slate-200 py-10">
                <div className="mx-auto max-w-6xl px-6">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-6">Retrieval pipeline</p>
                    <div className="flex flex-col md:flex-row items-stretch gap-0 border border-slate-200 rounded-xl overflow-hidden">
                        {PIPELINE.map((stage, i) => (
                            <div key={i} className={`flex-1 p-5 ${i < PIPELINE.length - 1 ? "border-b md:border-b-0 md:border-r border-slate-200" : ""}`}>
                                <div className="flex items-center gap-2 mb-3">
                                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-primary-600 border border-primary-200 bg-primary-50 rounded px-2 py-0.5">{stage.step}</span>
                                    {i < PIPELINE.length - 1 && <ChevronRight size={11} className="text-slate-300 hidden md:block" />}
                                </div>
                                <ul className="space-y-1.5">
                                    {stage.items.map((item, j) => (
                                        <li key={j} className="flex items-center gap-2 text-[12px] text-slate-700">
                                            <span className="w-1 h-1 rounded-full bg-slate-300 shrink-0" />{item}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Deep feature sections */}
            {DEEP_FEATURES.map((f, i) => (
                <section key={i} className={`section-pad border-b border-slate-200 ${f.inverse ? "bg-white" : "bg-[#F7F6F1]"}`}>
                    <div className="content-width-lg">
                        <div className="grid md:grid-cols-2 gap-12 items-center">
                            <motion.div
                                initial={{ opacity: 0, x: f.inverse ? 20 : -20 }}
                                whileInView={{ opacity: 1, x: 0 }}
                                viewport={{ once: true, margin: "-80px" }}
                                transition={{ duration: 0.5 }}
                                className={f.inverse ? "md:order-2" : ""}
                            >
                                <span className="tag-cobalt mb-4"><f.icon size={11} />{f.label}</span>
                                <h2 className="font-heading text-2xl md:text-3xl font-bold text-slate-900 mt-4 mb-4 tracking-tight">{f.title}</h2>
                                <p className="text-[14px] text-slate-600 leading-relaxed mb-6">{f.desc}</p>
                                <ul className="space-y-2.5">
                                    {f.bullets.map((b, j) => (
                                        <li key={j} className="flex items-center gap-2.5 text-[13px] text-slate-700">
                                            <CheckCircle2 size={13} className="text-primary-600 shrink-0" />{b}
                                        </li>
                                    ))}
                                </ul>
                            </motion.div>

                            <motion.div
                                initial={{ opacity: 0, x: f.inverse ? -20 : 20 }}
                                whileInView={{ opacity: 1, x: 0 }}
                                viewport={{ once: true, margin: "-80px" }}
                                transition={{ duration: 0.5, delay: 0.1 }}
                                className={`bg-slate-900 border border-slate-700 rounded-xl overflow-hidden ${f.inverse ? "md:order-1" : ""}`}
                            >
                                {i === 2 ? (
                                    /* Reranking before/after visual proof */
                                    <div className="p-6">
                                        <div className="flex items-center gap-2 mb-5">
                                            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary-600/20 border border-primary-500/30">
                                                <f.icon size={15} className="text-primary-400" />
                                            </div>
                                            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">Example output</p>
                                        </div>
                                        <p className="text-[10px] font-mono text-slate-500 mb-2">Query: "What is the refund policy for annual plans?"</p>
                                        <div className="space-y-4">
                                            <div>
                                                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-red-400 mb-1.5">Before — vector similarity only</p>
                                                <div className="space-y-1.5">
                                                    {[
                                                        { rank: 1, text: "Company overview and history…", score: "0.87 sim", warn: true },
                                                        { rank: 2, text: "Annual subscriptions are refundable…", score: "0.83 sim", warn: false },
                                                        { rank: 3, text: "Contact our support team at…", score: "0.79 sim", warn: true },
                                                    ].map((row, j) => (
                                                        <div key={j} className={`flex items-center justify-between text-[11px] font-mono rounded px-2.5 py-1.5 ${row.warn ? "bg-red-900/20 border border-red-800/30 opacity-70" : "bg-slate-800 border border-slate-700"}`}>
                                                            <span className="text-slate-400">#{row.rank} {row.text}</span>
                                                            <span className={row.warn ? "text-red-400" : "text-slate-400"}>{row.score}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                            <div>
                                                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-emerald-400 mb-1.5">After — cross-encoder reranking</p>
                                                <div className="space-y-1.5">
                                                    {[
                                                        { rank: 1, text: "Annual subscriptions are refundable…", score: "0.94 rel", good: true },
                                                        { rank: 2, text: "Company overview and history…", score: "0.31 rel", good: false },
                                                        { rank: 3, text: "Contact our support team at…", score: "0.12 rel", good: false },
                                                    ].map((row, j) => (
                                                        <div key={j} className={`flex items-center justify-between text-[11px] font-mono rounded px-2.5 py-1.5 ${row.good ? "bg-emerald-900/20 border border-emerald-800/30" : "bg-slate-800/40 border border-slate-700/40 opacity-50"}`}>
                                                            <span className={row.good ? "text-emerald-300" : "text-slate-500"}>#{row.rank} {row.text}</span>
                                                            <span className={row.good ? "text-emerald-400 font-bold" : "text-slate-500"}>{row.score}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                        <p className="text-[10px] text-slate-600 mt-3 font-mono">Correct answer promoted from rank 2 → rank 1</p>
                                    </div>
                                ) : (
                                    <div className="p-7">
                                        <div className="flex items-center gap-2.5 mb-5">
                                            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary-600/20 border border-primary-500/30">
                                                <f.icon size={15} className="text-primary-400" />
                                            </div>
                                            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400">{f.label}</p>
                                        </div>
                                        <div className="space-y-2">
                                            {f.bullets.map((b, j) => (
                                                <div key={j} className="flex items-center gap-2.5 text-[12px] text-slate-400 font-mono bg-slate-800/60 border border-slate-700/60 rounded-md px-3 py-2.5">
                                                    <span className="text-primary-500 font-bold select-none">›</span>{b}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </motion.div>
                        </div>
                    </div>
                </section>
            ))}

            {/* Secondary features */}
            <section className="section-pad bg-[#F7F6F1]">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }} className="mb-12">
                        <span className="tag mb-4">Production essentials</span>
                        <h2 className="font-heading text-3xl font-bold text-slate-900 mt-4 tracking-tight">The pieces most teams forget —<br />but need in production.</h2>
                    </motion.div>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {MORE.map((f, i) => (
                            <motion.div key={i} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-30px" }} transition={{ duration: 0.4, delay: (i % 4) * 0.06 }} className="bg-white border border-slate-200 rounded-xl p-5">
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 mb-4">
                                    <f.icon size={14} className="text-slate-600" />
                                </div>
                                <h3 className="font-heading text-[13px] font-bold text-slate-900 mb-1.5">{f.title}</h3>
                                <p className="text-[12px] text-slate-600 leading-relaxed">{f.desc}</p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="bg-slate-950 py-24">
                <div className="content-width text-center">
                    <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
                        <h2 className="font-heading text-4xl md:text-5xl font-bold text-white tracking-tight mb-5">
                            Stop guessing.
                            <br /><span className="text-primary-400">Start debugging.</span>
                        </h2>
                        <p className="text-[15px] text-slate-300 mb-10 max-w-md mx-auto leading-relaxed">Free plan. No credit card. Full access to all retrieval features — hybrid search, reranking, evaluation, RAG Inspector.</p>
                        <div className="flex items-center justify-center gap-4 flex-wrap">
                            <Link href="/register" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-7 py-3.5 rounded-md transition-all text-[14px]">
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
