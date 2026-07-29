"use client";

import { useSession, signOut } from "next-auth/react";
import { useMemo } from "react";
import { tokenStore } from "./token-store";

export function signOutUser() {
    if (typeof window !== "undefined") {
        localStorage.removeItem("demo_access_token");
        localStorage.removeItem("demo_refresh_token");
        localStorage.removeItem("demo_session_id");
        localStorage.removeItem("demo_user_info");
        localStorage.removeItem("is_demo_user");
    }
    tokenStore.set(null);
    signOut({ callbackUrl: "/login" });
}

export function useAuth() {
    const { data: session, status: nextAuthStatus } = useSession();

    const authStatus = useMemo(() => {
        // Check for demo user in localStorage (client-side only)
        if (typeof window !== "undefined") {
            const isDemoUser = localStorage.getItem("is_demo_user") === "true";
            const demoAccessToken = localStorage.getItem("demo_access_token");

            if (isDemoUser && demoAccessToken) {
                return "authenticated";
            }
        }

        // Fall back to NextAuth status
        return nextAuthStatus;
    }, [nextAuthStatus]);

    const user = useMemo(() => {
        // Check for demo user info in localStorage
        if (typeof window !== "undefined") {
            const isDemoUser = localStorage.getItem("is_demo_user") === "true";
            const demoUserInfo = localStorage.getItem("demo_user_info");

            if (isDemoUser && demoUserInfo) {
                try {
                    return JSON.parse(demoUserInfo);
                } catch {
                    return null;
                }
            }
        }

        // Fall back to NextAuth session user
        return session?.user || null;
    }, [session]);

    const isDemo = useMemo(() => {
        if (typeof window !== "undefined") {
            return localStorage.getItem("is_demo_user") === "true";
        }
        return false;
    }, []);

    const accessToken = useMemo(() => {
        // Check for demo access token
        if (typeof window !== "undefined") {
            const demoAccessToken = localStorage.getItem("demo_access_token");
            if (demoAccessToken) {
                return demoAccessToken;
            }
        }

        // Fall back to NextAuth session token
        return session?.accessToken;
    }, [session]);

    return {
        user,
        session,
        status: authStatus,
        isDemo,
        accessToken,
        isAuthenticated: authStatus === "authenticated",
        logout: signOutUser,
    };
}
