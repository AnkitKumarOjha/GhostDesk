export const SOLO_CLIENT_LIMIT = 5;

export type Plan = "solo" | "studio";

/** Founding accounts get Studio features regardless of stored plan. */
export function hasStudioFeatures(plan: Plan, founding: boolean): boolean {
  return plan === "studio" || founding;
}

/**
 * The single white-label gate for client-facing pages: returns the branding
 * fields for Studio/Founding workspaces and null for Solo — stored values are
 * IGNORED, not just hidden, on Solo (SPEC §3).
 */
export function workspaceBranding(workspace: {
  plan: Plan;
  founding: boolean;
  logoUrl: string | null;
  accentColor: string | null;
}): { logoUrl: string | null; accentColor: string | null } | null {
  return hasStudioFeatures(workspace.plan, workspace.founding)
    ? { logoUrl: workspace.logoUrl, accentColor: workspace.accentColor }
    : null;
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
