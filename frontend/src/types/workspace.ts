export type WorkspacePlan = "free" | "pro" | "business";
export type WorkspaceRole = "owner" | "admin" | "member" | "viewer";

export interface Workspace {
    id: number;
    name: string;
    slug: string;
    plan: WorkspacePlan;
    intended_plan: WorkspacePlan;
    member_count: number;
    created_at: string;
    role?: WorkspaceRole;
    is_current?: boolean;
}

export interface Membership {
    id: number;
    user: MemberUser;
    role: WorkspaceRole;
    invited_by: MemberUser | null;
    joined_at: string;
}

export interface MemberUser {
    id: number;
    email: string;
    first_name: string;
    last_name: string;
    full_name: string;
}

export interface Invitation {
    id: number;
    email: string;
    role: WorkspaceRole;
    invited_by: MemberUser | null;
    created_at: string;
    expires_at: string;
    is_pending: boolean;
}

export interface PublicInvitation {
    email: string;
    role: WorkspaceRole;
    workspace_name: string;
    inviter_name: string;
    is_pending: boolean;
    is_expired: boolean;
}

export interface MyMembership {
    id: number;
    role: WorkspaceRole;
}
