import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
    interface Session {
        accessToken: string;
        error?: string;
        isDemo?: boolean;
        sessionId?: string;
    }
    interface User {
        accessToken: string;
        refreshToken: string;
        isDemo?: boolean;
        sessionId?: string;
    }
}

declare module "next-auth/jwt" {
    interface JWT {
        accessToken?: string;
        refreshToken?: string;
        accessTokenExpiry?: number;
        error?: string;
        isDemo?: boolean;
        sessionId?: string;
    }
}
