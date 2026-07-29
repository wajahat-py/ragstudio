import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import type { JWT } from "next-auth/jwt";

const backendUrl =
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    "http://127.0.0.1:8000";

const ACCESS_TOKEN_LIFETIME_MS = 23 * 60 * 60 * 1000; // 23 h
const REFRESH_BUFFER_MS = 5 * 60 * 1000; // 5 min

async function refreshAccessToken(token: JWT): Promise<JWT> {
    try {
        const res = await fetch(`${backendUrl}/api/auth/token/refresh/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refresh: token.refreshToken }),
        });
        if (!res.ok) throw new Error("Refresh request failed");
        const data = await res.json();
        return {
            ...token,
            accessToken: data.access,
            accessTokenExpiry: Date.now() + ACCESS_TOKEN_LIFETIME_MS,
            error: undefined,
        };
    } catch {
        return { ...token, error: "RefreshAccessTokenError" };
    }
}

export const authOptions: NextAuthOptions = {
    providers: [
        CredentialsProvider({
            id: "demo-login",
            name: "Demo",
            credentials: {},
            async authorize() {
                console.log("🔐 Demo login authorize called");
                console.log("🌐 Backend URL:", backendUrl);

                try {
                    const tokenRes = await fetch(`${backendUrl}/api/auth/demo-login/`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({}),
                    });

                    console.log("📡 Backend response status:", tokenRes.status);

                    if (!tokenRes.ok) {
                        console.error("❌ Backend token request failed");
                        return null;
                    }

                    const tokenData = await tokenRes.json();
                    console.log("✅ Token data received:", {
                        hasAccess: !!tokenData.access,
                        hasRefresh: !!tokenData.refresh,
                        isDemo: tokenData.is_demo
                    });

                    if (!tokenData?.access || !tokenData?.refresh) {
                        console.error("❌ Missing tokens in response");
                        return null;
                    }

                    const userRes = await fetch(`${backendUrl}/api/auth/me/`, {
                        headers: { Authorization: `Bearer ${tokenData.access}` },
                    });

                    console.log("📡 User data response status:", userRes.status);

                    if (!userRes.ok) {
                        console.error("❌ User data request failed");
                        return null;
                    }

                    const user = await userRes.json();
                    console.log("✅ User data received:", user.email);

                    return {
                        id: String(user.id),
                        name: user.full_name || user.first_name || "Demo User",
                        email: user.email,
                        accessToken: tokenData.access,
                        refreshToken: tokenData.refresh,
                        isDemo: true,
                        sessionId: tokenData.session_id,
                    };
                } catch (error) {
                    console.error("❌ Demo login error:", error);
                    return null;
                }
            },
        }),
    ],

    callbacks: {
        async jwt({ token, user }) {
            if (user) {
                console.log("🔑 JWT callback - new user:", user.email);
                return {
                    ...token,
                    accessToken: (user as { accessToken?: string }).accessToken,
                    refreshToken: (user as { refreshToken?: string }).refreshToken,
                    accessTokenExpiry: Date.now() + ACCESS_TOKEN_LIFETIME_MS,
                    isDemo: (user as { isDemo?: boolean }).isDemo || false,
                    sessionId: (user as { sessionId?: string }).sessionId,
                };
            }

            if (Date.now() < (token.accessTokenExpiry as number) - REFRESH_BUFFER_MS) {
                return token;
            }

            return refreshAccessToken(token);
        },

        async session({ session, token }) {
            session.accessToken = token.accessToken as string;
            session.error = token.error as string | undefined;
            session.isDemo = token.isDemo as boolean;
            session.sessionId = token.sessionId as string | undefined;
            return session;
        },
    },

    pages: { signIn: "/login", error: "/login" },
    session: { strategy: "jwt" },
    secret: process.env.NEXTAUTH_SECRET,
    debug: true, // Enable debug mode for troubleshooting
};
