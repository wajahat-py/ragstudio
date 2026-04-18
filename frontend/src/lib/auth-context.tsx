"use client";

import { useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
import { tokenStore } from "./token-store";

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const { data: session, status } = useSession();

    useEffect(() => {
        if (session?.error === "RefreshAccessTokenError") {
            signOut({ callbackUrl: "/login" });
            return;
        }
        if (session?.accessToken) {
            tokenStore.set(session.accessToken);
        } else if (status === "unauthenticated") {
            tokenStore.set(null);
        }
    }, [session, status]);

    return <>{children}</>;
}
