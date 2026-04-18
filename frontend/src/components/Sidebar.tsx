"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import {
    LayoutDashboard, FolderKanban, LogOut,
    Settings, Users, User,
} from "lucide-react";
import { useWorkspace } from "@/lib/workspace-context";

const PRIMARY_NAV_ITEMS = [
    { name: "Dashboard",  href: "/dashboard", icon: LayoutDashboard, mobileLabel: "Home" },
    { name: "Projects",   href: "/projects",  icon: FolderKanban,    mobileLabel: "Projects" },
] as const;

const SETTINGS_ITEMS = [
    { name: "Team",      href: "/settings/team",      icon: Users },
    { name: "Settings",  href: "/settings/workspace", icon: Settings },
] as const;

function getInitials(name: string): string {
    return name.split(" ").filter(Boolean).map((n) => n[0]).join("").toUpperCase().slice(0, 2);
}

function isActivePath(pathname: string, href: string): boolean {
    if (href === "/projects") return pathname.startsWith("/projects");
    if (href === "/settings") return pathname.startsWith("/settings");
    return pathname === href;
}

function NavLink({
    href, name, icon: Icon, active,
}: {
    href: string; name: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    active: boolean;
}) {
    return (
        <Link
            href={href}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-all ${
                active
                    ? "bg-primary-50 text-primary-700 border border-primary-100"
                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            }`}
        >
            <Icon size={14} className={active ? "text-primary-600" : "text-slate-400"} />
            <span className="flex-1">{name}</span>
            {active && (
                <span className="w-1 h-1 rounded-full bg-primary-500" />
            )}
        </Link>
    );
}

function MobileNavLink({
    href, label, icon: Icon, active,
}: {
    href: string; label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
    active: boolean;
}) {
    return (
        <Link
            href={href}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-medium transition-colors rounded-md ${
                active ? "text-primary-600 bg-primary-50" : "text-slate-500"
            }`}
        >
            <Icon size={16} className={active ? "text-primary-600" : "text-slate-400"} />
            <span className="truncate">{label}</span>
        </Link>
    );
}

export default function Sidebar() {
    const pathname = usePathname();
    const { data: session } = useSession();
    const { workspace, role } = useWorkspace();

    const userName  = session?.user?.name ?? "";
    const userEmail = session?.user?.email ?? "";
    const initials  = userName ? getInitials(userName) : "?";

    return (
        <>
            {/* ── Desktop sidebar ───────────────────────────────────────────── */}
            <aside className="sticky top-0 hidden h-screen w-[216px] shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
                <div className="flex min-h-0 flex-1 flex-col">

                    {/* Logo */}
                    <div className="flex h-14 items-center border-b border-slate-200 px-4 shrink-0">
                        <Link href="/" className="flex items-center gap-2.5">
                            <div className="flex h-6 w-6 items-center justify-center rounded bg-primary-600">
                                <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                                    <path d="M2 4h4v2H2V4zm0 4h8v2H2V8zm6-4h4v2H8V4z" fill="white" />
                                </svg>
                            </div>
                            <span className="font-heading text-[14px] font-bold tracking-tight text-slate-900">RAG Studio</span>
                        </Link>
                    </div>

                    {/* Workspace name */}
                    {workspace && (
                        <div className="shrink-0 border-b border-slate-100 px-4 py-2.5">
                            <p className="truncate text-[11px] font-semibold text-slate-600 uppercase tracking-[0.06em]">
                                {workspace.name}
                            </p>
                        </div>
                    )}

                    {/* Nav */}
                    <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
                        {PRIMARY_NAV_ITEMS.map(({ name, href, icon }) => (
                            <NavLink key={href} href={href} name={name} icon={icon} active={isActivePath(pathname, href)} />
                        ))}

                        <div className="pt-4 pb-1">
                            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                Settings
                            </p>
                            {SETTINGS_ITEMS.map(({ name, href, icon }) => (
                                <NavLink key={href} href={href} name={name} icon={icon} active={pathname === href} />
                            ))}
                        </div>
                    </nav>

                    {/* User + sign out */}
                    <div className="shrink-0 border-t border-slate-200 p-3 space-y-0.5">
                        <Link
                            href="/profile"
                            className={`flex items-center gap-2.5 rounded-md px-3 py-2.5 transition-all ${
                                pathname === "/profile" ? "bg-primary-50 border border-primary-100" : "hover:bg-slate-100"
                            }`}
                        >
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">
                                {initials}
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className={`truncate text-[12px] font-semibold leading-tight ${pathname === "/profile" ? "text-primary-700" : "text-slate-800"}`}>
                                    {userName || "Account"}
                                </p>
                                <p className="truncate text-[10px] leading-tight text-slate-400">{userEmail}</p>
                            </div>
                            {role && (
                                <span className="shrink-0 text-[9px] font-bold uppercase tracking-wide text-slate-400 border border-slate-200 rounded px-1.5 py-0.5">
                                    {role}
                                </span>
                            )}
                        </Link>

                        <button
                            onClick={() => signOut({ callbackUrl: "/login" })}
                            className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-[12px] text-slate-400 transition-all hover:bg-red-50 hover:text-red-600"
                        >
                            <LogOut size={13} />
                            Sign out
                        </button>
                    </div>
                </div>
            </aside>

            {/* ── Mobile bottom bar ────────────────────────────────────────── */}
            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/96 backdrop-blur md:hidden">
                <div className="grid grid-cols-4 gap-1 px-2 py-2">
                    {PRIMARY_NAV_ITEMS.map(({ href, icon, mobileLabel }) => (
                        <MobileNavLink
                            key={href} href={href} label={mobileLabel} icon={icon}
                            active={isActivePath(pathname, href)}
                        />
                    ))}
                    <MobileNavLink href="/profile" label="Profile" icon={User} active={pathname === "/profile"} />
                    <button
                        onClick={() => signOut({ callbackUrl: "/login" })}
                        className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-medium text-slate-500 transition-colors hover:text-red-600 rounded-md"
                    >
                        <LogOut size={16} className="text-slate-400" />
                        <span className="truncate">Sign out</span>
                    </button>
                </div>
            </div>
        </>
    );
}
