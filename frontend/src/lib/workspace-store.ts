let _workspaceId: number | null = null;

export const workspaceStore = {
    get: (): number | null => _workspaceId,
    set: (id: number | null): void => { _workspaceId = id; },
};
