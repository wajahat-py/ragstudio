import axios from "axios";
import { getSession } from "next-auth/react";
import { workspaceStore } from "@/lib/workspace-store";
import { tokenStore } from "@/lib/token-store";

export const api = axios.create({
    baseURL: process.env.NEXT_PUBLIC_BACKEND_URL,
});

api.interceptors.request.use((config) => {
    const token = tokenStore.get();
    const wsId = workspaceStore.get();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    if (wsId) config.headers["X-Workspace-Id"] = String(wsId);
    return config;
});

api.interceptors.response.use(
    (response) => response,
    async (error) => {
        const original = error.config;
        if (error.response?.status === 401 && !original._retry) {
            original._retry = true;

            // Check for demo user first
            const isDemoUser = localStorage.getItem("is_demo_user") === "true";
            const demoRefreshToken = localStorage.getItem("demo_refresh_token");

            if (isDemoUser && demoRefreshToken) {
                try {
                    const response = await axios.post(
                        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/auth/token/refresh/`,
                        { refresh: demoRefreshToken }
                    );
                    const newAccessToken = response.data.access;
                    localStorage.setItem("demo_access_token", newAccessToken);
                    tokenStore.set(newAccessToken);
                    original.headers.Authorization = `Bearer ${newAccessToken}`;
                    return api(original);
                } catch (refreshError) {
                    // Demo token refresh failed, clear demo session
                    localStorage.removeItem("demo_access_token");
                    localStorage.removeItem("demo_refresh_token");
                    localStorage.removeItem("demo_session_id");
                    localStorage.removeItem("demo_user_info");
                    localStorage.removeItem("is_demo_user");
                    window.location.href = "/login";
                    return Promise.reject(refreshError);
                }
            }

            // Regular NextAuth session handling
            const session = await getSession();
            if (session?.accessToken && !session.error) {
                tokenStore.set(session.accessToken);
                original.headers.Authorization = `Bearer ${session.accessToken}`;
                return api(original);
            }
        }
        return Promise.reject(error);
    }
);
