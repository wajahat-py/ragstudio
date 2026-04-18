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
