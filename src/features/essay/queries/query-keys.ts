export const essayQueryKey = (essayId: string) => ['essay', essayId] as const;

export const entitlementsQueryKey = ['entitlements'] as const;

export const essayListRootKey = ['essays'] as const;
export const essayListKey = (userId: string) => [...essayListRootKey, userId] as const;

export const essayThemeListKey = (exam: string) => ['essay-themes', exam] as const;
export const essayThemeKey = (themeId: string) => ['essay-theme', themeId] as const;
export const essayConsentKey = (userId: string) => ['essay-consent', userId] as const;
