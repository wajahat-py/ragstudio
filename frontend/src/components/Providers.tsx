"use client";

import { SessionProvider } from "next-auth/react";
import { AuthProvider } from "@/lib/auth-context";
import { WorkspaceProvider } from "@/lib/workspace-context";

export default function Providers({ children }: { children: React.ReactNode }) {
    return (
        <SessionProvider>
            <AuthProvider>
                <WorkspaceProvider>
                    {children}
                </WorkspaceProvider>
            </AuthProvider>
        </SessionProvider>
    );
}
