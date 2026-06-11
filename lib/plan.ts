export const SOLO_CLIENT_LIMIT = 5;

export type Plan = "solo" | "studio";

/** Founding accounts get Studio features regardless of stored plan. */
export function hasStudioFeatures(plan: Plan, founding: boolean): boolean {
  return plan === "studio" || founding;
}

export function canCreateClient(opts: {
  plan: Plan;
  founding: boolean;
  currentClientCount: number;
}): { allowed: boolean; reason?: string } {
  if (hasStudioFeatures(opts.plan, opts.founding)) {
    return { allowed: true };
  }
  if (opts.currentClientCount >= SOLO_CLIENT_LIMIT) {
    return {
      allowed: false,
      reason: `The Solo plan includes up to ${SOLO_CLIENT_LIMIT} clients. Upgrade to Studio for unlimited clients.`,
    };
  }
  return { allowed: true };
}
