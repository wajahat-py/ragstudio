"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
    Database, MessageSquare, Code2, Headphones, Shield, BarChart2,
    CheckCircle2, ArrowRight, ChevronRight, Zap, Check, Users, FileText,
} from "lucide-react";

const fadeUp = {
    hidden: { opacity: 0, y: 20 },
    show:   { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
};
const stagger = (d = 0.08) => ({ hidden: {}, show: { transition: { staggerChildren: d } } });

const BUSINESS_FEATURES = [
    {
        icon: Database,
        title: "Instant Business Knowledge Base",
        desc: "Upload PDFs, product manuals, help guides, and company FAQs in seconds. Our platform automatically organizes your documents so your chatbot instantly learns everything about your business.",
        bullets: ["Supports PDF, Word, TXT, and Markdown", "Automatic document processing", "Organized by projects and categories", "Update or replace files anytime"],
    },
    {
        icon: MessageSquare,
        title: "Interactive Testing Playground",
        desc: "Test your chatbot before showing it to customers. Ask sample questions, review answers, and verify that citations point to the correct company documents.",
        bullets: ["Real-time chat preview sandbox", "Source document verification", "Check brand tone and clarity", "Instant test iterations"],
    },
    {
        icon: Code2,
        title: "One-Line Website Embed",
        desc: "Deploy your chatbot on any website instantly. Just copy a single line of code and paste it into your website builder, Shopify store, or custom web app.",
        bullets: ["Works with WordPress, Shopify, React & HTML", "Fully responsive chat widget", "Customizable colors and branding", "Instant updates when docs change"],
    },
    {
        icon: Shield,
        title: "Strictly Grounded & Safe",
        desc: "Your chatbot answers questions exclusively using your company knowledge base. When it encounters a question outside your docs, it politely directs customers to human support.",
        bullets: ["Zero hallucinations or guessing", "Graceful fallback for unknown questions", "Secure document storage", "Private to your team and customers"],
    },
    {
        icon: BarChart2,
        title: "Customer Analytics & Insights",
        desc: "See what your customers are asking about most. Track query volumes, popular questions, and customer satisfaction feedback to improve your business offerings.",
        bullets: ["30-day query volume trends", "Top customer questions tracked", "Customer feedback tracking", "Usage metrics and token monitoring"],
    },
    {
        icon: Headphones,
        title: "24/7 Automated Support",
        desc: "Deflect 60–80% of routine customer service inquiries. Give your customers immediate answers around the clock while freeing up your support team.",
        bullets: ["Instant answers day and night", "Reduced support ticket volume", "Faster customer response times", "Team collaboration seats"],
    },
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
                                <Zap size={11} /> Platform Features
                            </span>
                        </motion.div>
                        <motion.h1 variants={fadeUp} className="font-heading text-5xl md:text-6xl font-bold text-white leading-[1.06] tracking-tight mb-6 max-w-3xl">
                            Everything your business needs
                            <br /><span className="text-primary-400">to launch an AI chatbot.</span>
                        </motion.h1>
                        <motion.p variants={fadeUp} className="text-[16px] text-slate-300 max-w-xl mb-6 leading-relaxed">
                            From uploading your company documents to testing conversations and embedding the chat widget on your website — simple, fast, and code-free.
                        </motion.p>
                        <motion.div variants={fadeUp} className="flex items-center gap-2 mb-8">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <p className="text-[12px] text-slate-400">No technical background required · Built for business owners & support teams</p>
                        </motion.div>
                        <motion.div variants={fadeUp} className="flex items-center gap-4 flex-wrap">
                            <Link href="/login" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-6 py-3 rounded-md transition-all text-[14px]">
                                Try Free Demo <ArrowRight size={14} />
                            </Link>
                            <Link href="/pricing" className="inline-flex items-center gap-2 text-slate-400 hover:text-white font-medium text-[14px] transition-colors">
                                View pricing <ChevronRight size={14} />
                            </Link>
                        </motion.div>
                    </motion.div>
                </div>
            </section>

            {/* Features Grid */}
            <section className="section-pad bg-[#F7F6F1]">
                <div className="content-width-lg">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }} className="mb-14 text-center">
                        <span className="tag mb-4">Capabilities</span>
                        <h2 className="font-heading text-3xl md:text-4xl font-bold text-slate-900 mt-4 tracking-tight">
                            Powerful features made simple.
                        </h2>
                        <p className="mt-3 text-[15px] text-slate-600 max-w-xl mx-auto leading-relaxed">
                            Designed to help you automate customer support and engage website visitors effortlessly.
                        </p>
                    </motion.div>

                    <div className="grid md:grid-cols-2 gap-6">
                        {BUSINESS_FEATURES.map((f, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true, margin: "-40px" }}
                                transition={{ duration: 0.45, delay: i * 0.08 }}
                                className="bg-white border border-slate-200 rounded-xl p-8 shadow-xs hover:border-primary-200 transition-all flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50 border border-primary-100 text-primary-600 mb-5">
                                        <f.icon size={20} />
                                    </div>
                                    <h3 className="font-heading text-xl font-bold text-slate-900 mb-3">{f.title}</h3>
                                    <p className="text-[14px] text-slate-600 leading-relaxed mb-6">{f.desc}</p>
                                </div>
                                <ul className="space-y-2.5 pt-4 border-t border-slate-100">
                                    {f.bullets.map((b, j) => (
                                        <li key={j} className="flex items-center gap-2.5 text-[13px] text-slate-700">
                                            <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                                            {b}
                                        </li>
                                    ))}
                                </ul>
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
                            Ready to launch your
                            <br /><span className="text-primary-400">business AI chatbot?</span>
                        </h2>
                        <p className="text-[15px] text-slate-300 mb-10 max-w-md mx-auto leading-relaxed">Free demo. No credit card required. Upload your knowledge base, test answers, and embed your chatbot today.</p>
                        <div className="flex items-center justify-center gap-4 flex-wrap">
                            <Link href="/login" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-7 py-3.5 rounded-md transition-all text-[14px]">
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
