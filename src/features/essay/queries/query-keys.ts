export const essayQueryKey = (essayId: string) => ['essay', essayId] as const;

export const entitlementsQueryKey = ['entitlements'] as const;

export const essayListRootKey = ['essays'] as const;
export const essayListKey = (userId: string) => [...essayListRootKey, userId] as const;
