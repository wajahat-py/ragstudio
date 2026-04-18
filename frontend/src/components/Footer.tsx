"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight } from "lucide-react";

const APP_ROUTES  = ["/dashboard", "/projects", "/settings", "/profile", "/billing", "/invite"];
const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

export default function Footer() {
    const pathname = usePathname();
    if (APP_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return null;
    if (AUTH_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return null;

    return (
        <footer className="bg-slate-950 text-slate-400">
            <div className="mx-auto max-w-6xl px-6 pt-16 pb-8">

                {/* Main grid */}
                <div className="flex flex-col sm:flex-row items-start gap-10 mb-14">

                    {/* Brand */}
                    <div className="flex-1">
                        <Link href="/" className="flex items-center gap-2.5 mb-5">
                            <div className="w-7 h-7 rounded bg-primary-600 flex items-center justify-center">
                                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                                    <path d="M2 4h4v2H2V4zm0 4h8v2H2V8zm6-4h4v2H8V4z" fill="white" />
                                </svg>
                            </div>
                            <span className="font-heading font-bold text-[15px] text-white tracking-tight">RAG Studio</span>
                        </Link>
                        <p className="text-[13px] leading-relaxed text-slate-400 mb-6 max-w-[240px]">
                            Built to fix RAG failures — weak retrieval, missing evaluation, and zero debugging visibility.
                        </p>
                        <Link
                            href="/register"
                            className="inline-flex items-center gap-2 text-[13px] font-semibold bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-md transition-colors"
                        >
                            Start fixing your RAG pipeline <ArrowRight size={13} />
                        </Link>
                    </div>

                    {/* Product */}
                    <div>
                        <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 mb-5">Product</h3>
                        <ul className="space-y-3">
                            {[
                                { name: "Features", href: "/features" },
                                { name: "Pricing",  href: "/pricing"  },
                                { name: "Sign up",  href: "/register" },
                                { name: "Log in",   href: "/login"    },
                            ].map((l) => (
                                <li key={l.href}>
                                    <Link href={l.href} className="text-[13px] text-slate-400 hover:text-white transition-colors">
                                        {l.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>

                {/* Bottom bar */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-800 pt-7">
                    <p className="text-[12px] text-slate-500">
                        © {new Date().getFullYear()} RAG Studio. All rights reserved.
                    </p>
                    <div className="flex items-center gap-1 text-[12px] text-slate-500">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        All systems operational
                    </div>
                </div>

            </div>
        </footer>
    );
}
