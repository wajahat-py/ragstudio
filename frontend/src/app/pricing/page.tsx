"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Check, ArrowRight, Zap, Building2, ChevronRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useSession } from "next-auth/react";
import ContactSalesModal from "@/components/ContactSalesModal";
import { api } from "@/services/api";

const fadeUp = {
    hidden: { opacity: 0, y: 20 },
    show:   { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] } },
};
const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.1 } } };

const FREE_FEATURES = [
    "Up to 3 projects",
    "All retrieval features",
    "RAG Inspector + Evaluation",
    "Analytics dashboard",
    "1 team seat",
    "Community support",
];

const PRO_FEATURES = [
    "Unlimited projects",
    "Everything in Free",
    "Up to 5 team seats",
    "Priority email support",
    "Advanced analytics",
    "Embeddable widget",
];

const ENT_FEATURES = [
    "Unlimited everything",
    "Unlimited team seats",
    "Custom integrations",
    "Dedicated account manager",
    "SLA + compliance docs",
    "On-premise option",
];

const FAQ = [
    {
        q: "Can I start for free?",
        a: "Yes. The Free plan gives you full access to all retrieval features — hybrid search, HyDE, multi-query, reranking, evaluation, and analytics — on up to 3 projects.",
    },
    {
        q: "Do I need a credit card to sign up?",
        a: "No credit card required for the Free plan. You only need billing details when you upgrade to Pro.",
    },
    {
        q: "Can I switch plans later?",
        a: "Yes. You can upgrade or downgrade at any time from your workspace settings. Downgrades take effect at the end of your billing cycle.",
    },
    {
        q: "What happens to my data if I downgrade?",
        a: "Your data is preserved. If you exceed the Free plan limits, you'll need to archive some projects before the downgrade takes effect.",
    },
];

export default function PricingPage() {
    const [salesOpen, setSalesOpen] = useState(false);
    const [upgrading, setUpgrading] = useState(false);
    const [openFaq, setOpenFaq] = useState<number | null>(null);
    const { data: session } = useSession();
    const router = useRouter();

    async function handleUpgrade() {
        if (!session) { router.push("/register?plan=pro"); return; }
        setUpgrading(true);
        try {
            const res = await api.post<{ url: string }>("/api/billing/create-checkout-session/");
            window.location.href = res.data.url;
        } catch (err: unknown) {
            const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
            toast.error(detail ?? "Could not start checkout. Please try again.");
            setUpgrading(false);
        }
    }

    return (
        <div className="flex flex-col">

            {/* Hero */}
            <section className="bg-slate-950 pt-32 pb-20 relative overflow-hidden">
                <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: "linear-gradient(rgba(255,255,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,1) 1px, transparent 1px)", backgroundSize: "48px 48px" }} />
                <div className="mx-auto max-w-6xl px-6 relative text-center">
                    <motion.div initial="hidden" animate="show" variants={stagger}>
                        <motion.p variants={fadeUp} className="text-[11px] font-bold uppercase tracking-[0.12em] text-primary-400 mb-4">Pricing</motion.p>
                        <motion.h1 variants={fadeUp} className="font-heading text-5xl md:text-6xl font-bold text-white tracking-tight mb-5">
                            Start free.
                            <br /><span className="text-primary-400">Ship when ready.</span>
                        </motion.h1>
                        <motion.p variants={fadeUp} className="text-[16px] text-slate-300 max-w-lg mx-auto leading-relaxed">
                            Every plan includes the full retrieval stack — hybrid search, reranking, evaluation,
                            RAG Inspector. No feature gates. Upgrade when your team or workload demands it.
                        </motion.p>
                    </motion.div>
                </div>
            </section>

            {/* Plans */}
            <section className="bg-[#F7F6F1] py-16">
                <div className="mx-auto max-w-6xl px-6">
                    <motion.div
                        initial="hidden" animate="show" variants={stagger}
                        className="grid md:grid-cols-3 gap-4 max-w-4xl mx-auto"
                    >

                        {/* Free */}
                        <motion.div variants={fadeUp} className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col">
                            <div className="mb-7">
                                <div className="flex items-center gap-2.5 mb-4">
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100">
                                        <Zap size={15} className="text-slate-600" />
                                    </div>
                                    <span className="font-heading text-[15px] font-bold text-slate-900">Experiment</span>
                                    <span className="text-[10px] font-bold uppercase tracking-[0.1em] bg-slate-100 text-slate-500 border border-slate-200 rounded px-2 py-0.5">Free</span>
                                </div>
                                <div className="flex items-baseline gap-1 mb-2">
                                    <span className="font-heading text-4xl font-bold text-slate-900">$0</span>
                                    <span className="text-slate-500 text-[13px]">/month</span>
                                </div>
                                <p className="text-[12px] font-semibold text-primary-600 mb-1">Best for: Founders and engineers prototyping their first production RAG system.</p>
                                <p className="text-[12px] text-slate-500 leading-relaxed">Full retrieval features — not a stripped demo. Hybrid search, reranking, evaluation, RAG Inspector included.</p>
                            </div>
                            <ul className="space-y-2.5 mb-8 flex-1">
                                {FREE_FEATURES.map((f, i) => (
                                    <li key={i} className="flex items-start gap-2.5 text-[13px] text-slate-600">
                                        <Check size={14} className="text-emerald-600 shrink-0 mt-0.5" /> {f}
                                    </li>
                                ))}
                            </ul>
                            <Link href="/register?plan=free" className="block text-center bg-slate-900 hover:bg-slate-800 text-white font-semibold py-2.5 rounded-md text-[13px] transition-colors">
                                Get started free
                            </Link>
                        </motion.div>

                        {/* Pro */}
                        <motion.div variants={fadeUp} className="bg-slate-900 border border-slate-700 rounded-xl p-8 flex flex-col relative">
                            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                                <span className="inline-flex items-center gap-1 bg-primary-600 text-white text-[10px] font-bold uppercase tracking-[0.1em] px-3 py-1 rounded-full">
                                    Most popular
                                </span>
                            </div>
                            <div className="mb-7">
                                <div className="flex items-center gap-2.5 mb-4">
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-600/20 border border-primary-500/30">
                                        <ArrowRight size={15} className="text-primary-400" />
                                    </div>
                                    <span className="font-heading text-[15px] font-bold text-white">Production</span>
                                    <span className="text-[10px] font-bold uppercase tracking-[0.1em] bg-primary-900/60 text-primary-400 border border-primary-800 rounded px-2 py-0.5">Pro</span>
                                </div>
                                <div className="flex items-baseline gap-1 mb-2">
                                    <span className="font-heading text-4xl font-bold text-white">$29</span>
                                    <span className="text-slate-400 text-[13px]">/month</span>
                                </div>
                                <p className="text-[12px] font-semibold text-primary-400/90 mb-1">Best for: Teams running live AI systems who need scale, seats, and priority support.</p>
                                <p className="text-[12px] text-slate-400 leading-relaxed">Used for real production deployments — not demos. Analytics, team seats, priority email support.</p>
                            </div>
                            <ul className="space-y-2.5 mb-8 flex-1">
                                {PRO_FEATURES.map((f, i) => (
                                    <li key={i} className="flex items-start gap-2.5 text-[13px] text-slate-300">
                                        <Check size={14} className="text-primary-400 shrink-0 mt-0.5" /> {f}
                                    </li>
                                ))}
                            </ul>
                            <button
                                onClick={handleUpgrade}
                                disabled={upgrading}
                                className="flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-md text-[13px] transition-colors w-full"
                            >
                                {upgrading
                                    ? <><Loader2 size={14} className="animate-spin" />Redirecting…</>
                                    : <>{session ? "Upgrade to Pro" : "Get started"}<ArrowRight size={13} /></>}
                            </button>
                        </motion.div>

                        {/* Enterprise */}
                        <motion.div variants={fadeUp} className="bg-white border border-slate-200 rounded-xl p-8 flex flex-col">
                            <div className="mb-7">
                                <div className="flex items-center gap-2.5 mb-4">
                                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100">
                                        <Building2 size={15} className="text-slate-600" />
                                    </div>
                                    <span className="font-heading text-[15px] font-bold text-slate-900">Enterprise</span>
                                </div>
                                <div className="flex items-baseline gap-1 mb-2">
                                    <span className="font-heading text-3xl font-bold text-slate-900">Custom</span>
                                </div>
                                <p className="text-[12px] font-semibold text-primary-600 mb-1">Best for: Large teams with compliance requirements or custom infrastructure needs.</p>
                                <p className="text-[12px] text-slate-500 leading-relaxed">Dedicated support, SLA, on-premise options, and custom integrations.</p>
                            </div>
                            <ul className="space-y-2.5 mb-8 flex-1">
                                {ENT_FEATURES.map((f, i) => (
                                    <li key={i} className="flex items-start gap-2.5 text-[13px] text-slate-600">
                                        <Check size={14} className="text-slate-400 shrink-0 mt-0.5" /> {f}
                                    </li>
                                ))}
                            </ul>
                            <button
                                onClick={() => setSalesOpen(true)}
                                className="block w-full text-center border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-800 font-semibold py-2.5 rounded-md text-[13px] transition-colors"
                            >
                                Contact sales
                            </button>
                        </motion.div>

                    </motion.div>
                </div>
            </section>

            {/* Comparison row */}
            <section className="bg-white border-y border-slate-200 py-10">
                <div className="mx-auto max-w-6xl px-6">
                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 mb-6 text-center">All plans include</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-3xl mx-auto">
                        {[
                            "Hybrid search + reranking",
                            "Evaluation suite",
                            "RAG Inspector",
                            "Analytics dashboard",
                            "Feedback loop",
                            "Prompt versioning",
                            "Document processing",
                            "Embeddable widget",
                        ].map((item, i) => (
                            <div key={i} className="flex items-center gap-2 text-[12px] text-slate-700">
                                <Check size={13} className="text-primary-600 shrink-0" /> {item}
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* FAQ */}
            <section className="section-pad bg-[#F7F6F1]">
                <div className="content-width">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }} className="mb-10">
                        <h2 className="font-heading text-2xl md:text-3xl font-bold text-slate-900 tracking-tight">Frequently asked questions</h2>
                    </motion.div>
                    <div className="space-y-2 max-w-2xl">
                        {FAQ.map((item, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 10 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ duration: 0.35, delay: i * 0.05 }}
                                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                            >
                                <button
                                    className="flex items-center justify-between w-full px-6 py-4 text-left text-[14px] font-semibold text-slate-900 hover:bg-slate-50 transition-colors"
                                    onClick={() => setOpenFaq(openFaq === i ? null : i)}
                                >
                                    {item.q}
                                    <ChevronRight size={15} className={`text-slate-400 shrink-0 transition-transform ${openFaq === i ? "rotate-90" : ""}`} />
                                </button>
                                {openFaq === i && (
                                    <div className="px-6 pb-5 text-[13px] text-slate-600 leading-relaxed border-t border-slate-100 pt-4">
                                        {item.a}
                                    </div>
                                )}
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* CTA */}
            <section className="bg-slate-950 py-24">
                <div className="content-width text-center">
                    <motion.div initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}>
                        <h2 className="font-heading text-4xl font-bold text-white tracking-tight mb-4">Start building today.</h2>
                        <p className="text-[15px] text-slate-300 mb-8">Free plan. No credit card. No time limit.</p>
                        <Link href="/register" className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold px-7 py-3.5 rounded-md transition-all text-[14px]">
                            Get started free <ArrowRight size={15} />
                        </Link>
                    </motion.div>
                </div>
            </section>

            <ContactSalesModal open={salesOpen} onClose={() => setSalesOpen(false)} />
        </div>
    );
}
