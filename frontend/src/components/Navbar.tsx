"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

const APP_ROUTES  = ["/dashboard", "/projects", "/settings", "/profile", "/billing", "/invite"];
const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

export default function Navbar() {
    const [isScrolled, setIsScrolled] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const pathname = usePathname();

    useEffect(() => {
        const handleScroll = () => setIsScrolled(window.scrollY > 16);
        window.addEventListener("scroll", handleScroll, { passive: true });
        return () => window.removeEventListener("scroll", handleScroll);
    }, []);

    if (APP_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return null;
    if (AUTH_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return null;

    const isSolid = isScrolled;

    const navLinks = [
        { name: "Features", href: "/features" },
        { name: "Pricing",  href: "/pricing"  },
    ];

    return (
        <header
            className={`fixed top-0 w-full z-50 transition-all duration-300 ${
                isSolid
                    ? "bg-slate-950/95 backdrop-blur-md border-b border-slate-800"
                    : "bg-transparent"
            }`}
        >
            <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between">
                {/* Logo */}
                <Link href="/" className="flex items-center gap-2.5 shrink-0">
                    <div className="w-7 h-7 rounded bg-primary-600 flex items-center justify-center">
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                            <path d="M2 4h4v2H2V4zm0 4h8v2H2V8zm6-4h4v2H8V4z" fill="white" />
                        </svg>
                    </div>
                    <span className="font-heading font-bold text-[15px] tracking-tight text-white">
                        RAG Studio
                    </span>
                </Link>

                {/* Desktop nav */}
                <nav className="hidden md:flex items-center gap-1">
                    {navLinks.map((link) => (
                        <Link
                            key={link.name}
                            href={link.href}
                            className={`px-4 py-2 rounded-md text-[13px] font-medium transition-colors ${
                                pathname === link.href
                                    ? "text-white bg-white/10"
                                    : "text-slate-400 hover:text-white hover:bg-white/8"
                            }`}
                        >
                            {link.name}
                        </Link>
                    ))}
                </nav>

                {/* Desktop CTA */}
                <div className="hidden md:flex items-center gap-3">
                    <Link
                        href="/login"
                        className="text-[13px] font-medium text-slate-400 hover:text-white transition-colors px-3 py-2"
                    >
                        Log in
                    </Link>
                    <Link
                        href="/register"
                        className="text-[13px] font-semibold bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-md transition-colors"
                    >
                        Start free
                    </Link>
                </div>

                {/* Mobile toggle */}
                <button
                    className="md:hidden p-2 text-slate-400 hover:text-white transition-colors rounded-md"
                    onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                    aria-label="Toggle menu"
                >
                    {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
                </button>
            </div>

            {/* Mobile menu */}
            {mobileMenuOpen && (
                <div className="md:hidden bg-slate-950 border-b border-slate-800 absolute w-full top-16 left-0 flex flex-col p-4 gap-1">
                    {navLinks.map((link) => (
                        <Link
                            key={link.name}
                            href={link.href}
                            onClick={() => setMobileMenuOpen(false)}
                            className="text-[14px] font-medium text-slate-400 hover:text-white px-3 py-2.5 rounded-md hover:bg-white/8 transition-colors"
                        >
                            {link.name}
                        </Link>
                    ))}
                    <div className="h-px bg-slate-800 my-2" />
                    <Link
                        href="/login"
                        onClick={() => setMobileMenuOpen(false)}
                        className="text-[14px] font-medium text-slate-400 hover:text-white px-3 py-2.5 rounded-md hover:bg-white/8 transition-colors"
                    >
                        Log in
                    </Link>
                    <Link
                        href="/register"
                        onClick={() => setMobileMenuOpen(false)}
                        className="text-[14px] font-semibold bg-primary-600 text-white px-4 py-3 rounded-md text-center hover:bg-primary-700 transition-colors mt-1"
                    >
                        Start building free
                    </Link>
                </div>
            )}
        </header>
    );
}
