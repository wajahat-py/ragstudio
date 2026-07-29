"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "@/lib/use-auth";
import { workspaceStore } from "@/lib/workspace-store";
import { api } from "@/services/api";
import type { Workspace, MyMembership, WorkspaceRole } from "@/types/workspace";

interface WorkspaceContextValue {
    workspace: Workspace | null;
    membership: MyMembership | null;
    role: WorkspaceRole | null;
    canEdit: boolean;
    canInvite: boolean;
    canManageBilling: boolean;
    isLoading: boolean;
    refresh: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
    workspace: null,
    membership: null,
    role: null,
    canEdit: false,
    canInvite: false,
    canManageBilling: false,
    isLoading: true,
    refresh: async () => {},
});

function derivePerms(role: WorkspaceRole | null) {
    if (!role) return { canEdit: false, canInvite: false, canManageBilling: false };
    return {
        canEdit: ["owner", "admin", "member"].includes(role),
        canInvite: ["owner", "admin"].includes(role),
        canManageBilling: role === "owner",
    };
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
    const { status, accessToken } = useAuth();
    const [workspace, setWorkspace] = useState<Workspace | null>(null);
    const [membership, setMembership] = useState<MyMembership | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const clearState = useCallback(() => {
        setWorkspace(null);
        setMembership(null);
        workspaceStore.set(null);
    }, []);

    const refresh = useCallback(async () => {
        if (!accessToken) {
            clearState();
            setIsLoading(false);
            return;
        }
        setIsLoading(true);
        try {
            const res = await api.get("/api/auth/me/");
            const data = res.data;
            const nextWs = data.workspace ?? null;
            const nextMembership = data.membership ?? null;
            setWorkspace(nextWs);
            setMembership(nextMembership);
            workspaceStore.set(nextWs?.id ?? null);
        } catch {
            clearState();
        } finally {
            setIsLoading(false);
        }
    }, [clearState, accessToken]);

    useEffect(() => {
        if (status === "loading") return;
        void refresh();
    }, [refresh, status]);

    const role = membership?.role ?? null;
    const perms = derivePerms(role);

    return (
        <WorkspaceContext.Provider value={{ workspace, membership, role, isLoading, refresh, ...perms }}>
            {children}
        </WorkspaceContext.Provider>
    );
}

export function useWorkspace() {
    return useContext(WorkspaceContext);
}
