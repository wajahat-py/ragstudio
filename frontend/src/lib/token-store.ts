let _accessToken: string | null = null;

export const tokenStore = {
    get: (): string | null => _accessToken,
    set: (token: string | null): void => { _accessToken = token; },
};
