"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/lib/use-auth";
import {
    ArrowRight, MessageSquare, Shield, CheckCircle2,
    Headphones, BookOpen, FileText, ChevronRight,
    Database, Code2, BarChart2, Check,
} from "lucide-react";

const fadeUp = {
    hidden: { opacity: 0, y: 24 },
    show:   { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as any } },
};
const stagger = (delay = 0.1) => ({ hidden: {}, show: { transition: { staggerChildren: delay } } });

const BUSINESS_BENEFITS = [
    {
        icon: Headphones,
        title: "24/7 Customer Support",
        desc: "Answer customer questions instantly around the clock. Deflect routine support tickets and let your team focus on high-value tasks.",
    },
    {
        icon: Shield,
        title: "Zero Hallucinations",
        desc: "Your chatbot is strictly trained on your business documents. If it doesn't know an answer, it politely directs customers to human support instead of guessing.",
    },
    {
        icon: Code2,
        title: "Embed in Seconds",
        desc: "No technical skills required. Copy a single line of code and paste it into your website, Shopify store, or web app to go live instantly.",
    },
];

const USE_CASES = [
    {
        icon:    Headphones,
        title:   "Customer Support",
        outcome: "Automate 80% of repetitive questions",
        desc:    "Train your bot on help center docs, product manuals, and FAQs. Customers get instant, accurate answers 24/7.",
        items:   ["Instant 24/7 answers", "Cited source documents", "Zero guesswork"],
        accent:  "bg-primary-50 border-primary-100",
        iconBg:  "bg-primary-600",
    },
    {
        icon:    BookOpen,
        title:   "Internal Team Wiki",
        outcome: "Onboard new employees 3× faster",
        desc:    "Give your team instant access to company policies, HR guidelines, and operational runbooks in plain English.",
        items:   ["Instant policy lookup", "Always up-to-date answers", "Reduced Slack interruptions"],
        accent:  "bg-white border-slate-200",
        iconBg:  "bg-slate-800",
    },
    {
        icon:    FileText,
        title:   "Product & Sales FAQ",
        outcome: "Convert more website visitors",
        desc:    "Let prospective clients ask detailed questions about your products, pricing, and services directly on your site.",
        items:   ["Natural language product Q&A", "Higher website conversion", "Fewer pre-sales emails"],
        accent:  "bg-emerald-50 border-emerald-100",
        iconBg:  "bg-emerald-600",
    },
];

const DEMO_CONVERSATIONS = [
    {
        label: "Refund Policy",
        messages: [
            { role: "user",      text: "What is your refund policy for annual plans?" },
            { role: "assistant", text: "Annual subscriptions are eligible for a full refund within 14 days of purchase. After 14 days, no refunds are issued, but your access continues until the billing period ends.", sources: ["refund-policy.pdf"] },
        ],
    },
    {
        label: "Account Security",
        messages: [
            { role: "user",      text: "How do I set up two-factor authentication?" },
            { role: "assistant", text: "To enable 2FA: go to Account Settings → Security → Two-Factor Authentication. Click \"Enable\", scan the QR code with your authenticator app, and enter the 6-digit confirmation code.", sources: ["security-guide.pdf"] },
        ],
    },
    {
        label: "Pricing & Shipping",
        messages: [
            { role: "user",      text: "Do you offer international shipping?" },
            { role: "assistant", text: "Yes! We ship worldwide to over 100 countries. Standard international shipping takes 5–10 business days, and expedited shipping is available at checkout.", sources: ["shipping-faq.pdf"] },
        ],
    },
];

function LiveDemo() {
    const [active, setActive] = useState(0);
    const [step, setStep] = useState(0);

    useEffect(() => {
        setStep(0);
        const t1 = setTimeout(() => setStep(1), 500);
        const t2 = setTimeout(() => setStep(2), 1500);
        return () => { clearTimeout(t1); clearTimeout(t2); };
    }, [active]);

    const convo = DEMO_CONVERSATIONS[active];
    const assistant = convo.messages[1] as any;

    return (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="flex items-center gap-0 border-b border-slate-100 px-4 pt-3 bg-slate-50/50">
                {DEMO_CONVERSATIONS.map((c, i) => (
                    <button
                        key={i}
                        onClick={() => setActive(i)}
                        className={`px-4 py-2 text-[12px] font-medium rounded-t-lg transition-colors mr-1 ${
                            active === i
                                ? "bg-white text-slate-900 border border-slate-200 border-b-white -mb-px shadow-xs"
                                : "text-slate-500 hover:text-slate-800"
                        }`}
                    >
                        {c.label}
                    </button>
                ))}
            </div>

            <div className="p-5 space-y-4 min-h-[220px] bg-slate-50">
                <motion.div
                    key={`user-${active}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className="flex justify-end"
                >
                    <div className="bg-primary-600 text-white text-[13px] rounded-2xl rounded-br-sm px-4 py-2.5 max-w-[80%] leading-relaxed shadow-sm">
                        {convo.messages[0].text}
                    </div>
                </motion.div>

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
                            <div className="border rounded-2xl rounded-bl-sm px-4 py-3 max-w-[85%] bg-white border-slate-200 shadow-xs">
                                <p className="text-[13px] text-slate-700 leading-relaxed">{assistant.text}</p>
                                {assistant.sources?.length > 0 && (
                                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                                        {assistant.sources.map((s: string, i: number) => (
                                            <span key={i} className="inline-flex items-center gap-1 text-[10px] font-medium bg-primary-50 text-primary-700 border border-primary-100 rounded-full px-2.5 py-0.5">
                                                <FileText size={9} />
                                                Source: {s}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between bg-white">
                <div className="flex items-center gap-2 text-[11px] text-slate-500 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Live preview · Trained on your business knowledge base
                </div>
                <span className="text-[11px] text-slate-400">Powered by <span className="font-semibold text-slate-600">RAG Studio</span></span>
            </div>
        </div>
    );
}

export default function HomePage() {
    const { status } = useAuth();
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

                <div className="mx-auto max-w-6xl px-6 relative">
                    <motion.div initial="hidden" animate="show" variants={stagger(0.12)} className="max-w-3xl">
                        <motion.div variants={fadeUp} className="mb-7">
                            <span className="inline-flex items-center gap-2 rounded border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                AI Chatbot Builder for Businesses
                            </span>
                        </motion.div>

                        <motion.h1 variants={fadeUp} className="font-heading text-5xl md:text-[64px] font-bold text-white leading-[1.04] tracking-tight mb-6">
                            Create an AI chatbot
                            <br />for your business in seconds.
                            <br /><span className="text-primary-400">Train, test, and embed anywhere.</span>
                        </motion.h1>

                        <motion.p variants={fadeUp} className="text-[17px] text-slate-300 max-w-xl mb-10 leading-relaxed">
                            Turn your company documents, PDFs, and FAQs into a 24/7 AI customer assistant.
                            Test conversations instantly and embed the chatbot on your website with one simple line of code.
                        </motion.p>

                        <motion.div variants={fadeUp} className="flex items-center gap-4 flex-wrap">
                            <Link href="/login" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-6 py-3 rounded-md transition-all text-[14px] shadow-lg shadow-primary-600/25 active:scale-[0.98]">
                                Try Free Demo <ArrowRight size={15} />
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
                        className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-0 border border-slate-800 rounded-xl overflow-hidden max-w-2xl bg-slate-900/50"
                    >
                        {[
                            { val: "24/7",    label: "automated customer support" },
                            { val: "< 2 min", label: "to launch your chatbot"     },
                            { val: "100%",    label: "grounded in your documents" },
                            { val: "1 line",  label: "of code to embed on site"   },
                        ].map((stat, i) => (
                            <div key={i} className={`px-5 py-5 ${i < 3 ? "border-r border-slate-800" : ""}`}>
                                <p className="font-heading text-2xl font-bold text-white">{stat.val}</p>
                                <p className="text-[11px] text-slate-400 mt-0.5">{stat.label}</p>
                            </div>
                        ))}
                    </motion.div>
                </div>
            </section>

            {/* ── 3 SIMPLE STEPS ────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1] border-b border-slate-200">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }} className="mb-14 text-center">
                        <span className="tag mb-4">How it works</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            Build and launch your chatbot
                            <br />in 3 simple steps.
                        </h2>
                        <p className="mt-4 text-[15px] text-slate-600 max-w-xl mx-auto leading-relaxed">
                            No technical background or coding required. Everything is designed for business owners and support teams.
                        </p>
                    </motion.div>

                    <div className="grid md:grid-cols-3 gap-6 mb-12">
                        {[
                            {
                                step: "01",
                                title: "Upload Business Knowledge",
                                desc: "Drag and drop your PDFs, product manuals, help guides, and company FAQs. Our platform reads and organizes everything automatically.",
                                icon: Database,
                            },
                            {
                                step: "02",
                                title: "Test Your Chatbot",
                                desc: "Preview conversations in real-time. Ask questions, verify answers, and make sure your bot speaks with your brand voice.",
                                icon: MessageSquare,
                            },
                            {
                                step: "03",
                                title: "Embed on Your Website",
                                desc: "Copy a single snippet of code and paste it onto your website. Your 24/7 AI customer support assistant is instantly live.",
                                icon: Code2,
                            },
                        ].map((s, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.45, delay: i * 0.1 }}
                                className="bg-white border border-slate-200 rounded-xl p-7 shadow-xs hover:border-primary-200 transition-all"
                            >
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50 border border-primary-100 text-primary-600">
                                        <s.icon size={18} />
                                    </div>
                                    <span className="font-heading text-2xl font-bold text-slate-300">{s.step}</span>
                                </div>
                                <h3 className="font-heading text-lg font-bold text-slate-900 mb-2">{s.title}</h3>
                                <p className="text-[13px] text-slate-600 leading-relaxed">{s.desc}</p>
                            </motion.div>
                        ))}
                    </div>

                    <div className="grid md:grid-cols-3 gap-4">
                        {BUSINESS_BENEFITS.map((b, i) => (
                            <div key={i} className="bg-white/80 border border-slate-200 rounded-xl p-6 flex items-start gap-3.5">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600 mt-0.5">
                                    <CheckCircle2 size={16} />
                                </div>
                                <div>
                                    <h4 className="font-heading text-[14px] font-bold text-slate-900 mb-1">{b.title}</h4>
                                    <p className="text-[12px] text-slate-600 leading-relaxed">{b.desc}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── LIVE PREVIEW DEMO ─────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1] border-b border-slate-200">
                <div className="content-width-lg">
                    <div className="grid md:grid-cols-2 gap-12 items-center">
                        <motion.div initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
                            <span className="tag mb-5">Interactive Preview</span>
                            <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 mb-5 tracking-tight">
                                Test your chatbot
                                <br />before going live.
                            </h2>
                            <p className="text-[15px] text-slate-600 leading-relaxed mb-6">
                                See how your AI chatbot responds to customer inquiries in real-time.
                                Every answer is grounded in your uploaded knowledge base with exact source citations.
                            </p>
                            <ul className="space-y-3">
                                {[
                                    "Answers customer questions accurately 24/7",
                                    "Cites official company documents for verification",
                                    "Directs customers to human support when needed",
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

            {/* ── USE CASES ─────────────────────────────────────────────────── */}
            <section className="section-pad bg-[#F7F6F1] border-b border-slate-200">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.5 }} className="mb-14 text-center">
                        <span className="tag mb-4">Use cases</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            Built for every team in your business.
                        </h2>
                        <p className="mt-3 text-[15px] text-slate-600 max-w-xl mx-auto leading-relaxed">
                            From customer support to internal employee onboarding.
                        </p>
                    </motion.div>

                    <div className="grid md:grid-cols-3 gap-6">
                        {USE_CASES.map((uc, i) => (
                            <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-40px" }} transition={{ duration: 0.45, delay: i * 0.1 }}
                                className={`border rounded-xl p-7 shadow-xs ${uc.accent}`}>
                                <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${uc.iconBg} mb-4 text-white`}>
                                    <uc.icon size={18} />
                                </div>
                                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 mb-1">{uc.title}</p>
                                <h3 className="font-heading text-lg font-bold text-slate-900 mb-3 leading-snug">{uc.outcome}</h3>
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
                            Simple pricing. Start free today.
                        </h2>
                    </motion.div>

                    <div className="grid md:grid-cols-2 gap-6 max-w-2xl mx-auto">
                        {[
                            { name: "Starter", label: "Free", price: "$0", period: "", builtFor: "Great for testing out your first business chatbot and exploring features.", desc: "Full access to knowledge base uploads, chat testing, and embed widgets.", items: ["3 chatbots", "Unlimited test chats", "Website embed widget"], cta: "Start Free Demo", href: "/login", highlight: false },
                            { name: "Business", label: "Pro", price: "$29", period: "/mo", builtFor: "Best for growing businesses needing live support and team collaboration.", desc: "For companies running live customer support. Priority support & analytics.", items: ["Unlimited chatbots", "Team member seats", "Advanced analytics & support"], cta: "Start Pro Plan", href: "/login", highlight: true },
                        ].map((plan, i) => (
                            <motion.div key={i} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.45, delay: i * 0.1 }}
                                className={`rounded-xl p-7 shadow-xs ${plan.highlight ? "bg-slate-900 border border-slate-700 text-white" : "bg-white border border-slate-200 text-slate-900"}`}>
                                <div className="mb-5">
                                    <div className="flex items-center gap-2 mb-2">
                                        <p className="text-[14px] font-bold tracking-tight">{plan.name}</p>
                                        <span className={`text-[10px] font-bold uppercase tracking-[0.1em] px-2 py-0.5 rounded ${plan.highlight ? "bg-primary-900/60 text-primary-400 border border-primary-800" : "bg-slate-100 text-slate-600 border border-slate-200"}`}>{plan.label}</span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="font-heading text-4xl font-bold">{plan.price}</span>
                                        {plan.period && <span className={`text-sm ${plan.highlight ? "text-slate-400" : "text-slate-500"}`}>{plan.period}</span>}
                                    </div>
                                    <p className={`mt-2 text-[12px] font-semibold ${plan.highlight ? "text-primary-400" : "text-primary-600"}`}>
                                        {plan.builtFor}
                                    </p>
                                    <p className={`mt-1.5 text-[12px] ${plan.highlight ? "text-slate-300" : "text-slate-600"}`}>{plan.desc}</p>
                                </div>
                                <ul className="space-y-2.5 mb-6">
                                    {plan.items.map((item, j) => (
                                        <li key={j} className={`flex items-center gap-2 text-[13px] ${plan.highlight ? "text-slate-200" : "text-slate-700"}`}>
                                            <CheckCircle2 size={14} className={plan.highlight ? "text-primary-400" : "text-emerald-600"} />
                                            {item}
                                        </li>
                                    ))}
                                </ul>
                                <Link href={plan.href} className={`block text-center font-semibold py-3 rounded-md text-[14px] transition-all ${plan.highlight ? "bg-primary-600 hover:bg-primary-700 text-white shadow-md" : "bg-slate-900 hover:bg-slate-800 text-white"}`}>
                                    {plan.cta}
                                </Link>
                            </motion.div>
                        ))}
                    </div>

                    <p className="text-center mt-6 text-[13px] text-slate-500">
                        Need enterprise customization?{" "}
                        <Link href="/pricing" className="text-primary-600 font-medium hover:underline underline-offset-2">View all pricing options →</Link>
                    </p>
                </div>
            </section>

            {/* ── FINAL CTA ─────────────────────────────────────────────────── */}
            <section className="bg-slate-950 py-24">
                <div className="content-width text-center">
                    <motion.div initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
                        <h2 className="font-heading text-4xl md:text-5xl font-bold text-white tracking-tight mb-5">
                            Ready to launch your
                            <br /><span className="text-primary-400">business AI chatbot?</span>
                        </h2>
                        <p className="text-[16px] text-slate-300 mb-10 max-w-lg mx-auto leading-relaxed">
                            Upload your business documents, test your custom chatbot, and embed it on your website in under 2 minutes. Free demo, no credit card required.
                        </p>
                        <div className="flex items-center justify-center gap-4 flex-wrap">
                            <Link href="/login" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-7 py-3.5 rounded-md transition-all text-[14px] shadow-lg shadow-primary-600/20 active:scale-[0.98]">
                                Try Free Demo <ArrowRight size={15} />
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
