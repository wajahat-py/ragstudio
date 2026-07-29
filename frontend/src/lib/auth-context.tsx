"use client";

import { useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
import { tokenStore } from "./token-store";

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const { data: session, status } = useSession();

    useEffect(() => {
        // Check for demo user in localStorage
        const isDemoUser = localStorage.getItem("is_demo_user") === "true";
        const demoAccessToken = localStorage.getItem("demo_access_token");

        if (isDemoUser && demoAccessToken) {
            console.log("🎭 Using demo user tokens from localStorage");
            tokenStore.set(demoAccessToken);
            return;
        }

        // Regular NextAuth session handling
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
