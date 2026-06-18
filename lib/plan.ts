export type Plan = "free" | "solo" | "studio";

export interface PlanConfig {
  label: string;
  /** Max active clients; Infinity = unlimited. */
  clientLimit: number;
  /** White-label (logo + accent) on client-facing pages. */
  whiteLabel: boolean;
  /** Automatic 24h/48h approval nudges. */
  autoNudges: boolean;
}

/**
 * Single source of truth for plan gating (SPEC §3 + Free tier). Every limit
 * lives here — never a magic number elsewhere. Founding is a flag that grants
 * the Studio config (see effectivePlanConfig); only its display label differs.
 *
 * Free is the unpaid signup default: enough to reach the aha (1 client, full
 * voice engine + drafting + approval links) but no white-label and no
 * auto-nudges. Solo and Studio are the paid tiers.
 */
export const PLAN_CONFIG: Record<Plan, PlanConfig> = {
  free: { label: "Free", clientLimit: 1, whiteLabel: false, autoNudges: false },
  solo: { label: "Solo", clientLimit: 5, whiteLabel: false, autoNudges: true },
  studio: {
    label: "Studio",
    clientLimit: Infinity,
    whiteLabel: true,
    autoNudges: true,
  },
};

/** Founding accounts get Studio features regardless of stored plan. */
export function hasStudioFeatures(plan: Plan, founding: boolean): boolean {
  return plan === "studio" || founding;
}

/** The gating config in force for a workspace (founding → Studio's config). */
export function effectivePlanConfig(plan: Plan, founding: boolean): PlanConfig {
  return founding ? PLAN_CONFIG.studio : PLAN_CONFIG[plan];
}

/** Display label: "Founding" for founding accounts, else the plan's label. */
export function planLabel(plan: Plan, founding: boolean): string {
  return founding ? "Founding" : PLAN_CONFIG[plan].label;
}

/**
 * One-line "what's included", derived from the gating config so settings and
 * marketing copy never drift from what's actually enforced.
 */
export function planIncludesSummary(plan: Plan, founding: boolean): string {
  const config = effectivePlanConfig(plan, founding);
  const clients =
    config.clientLimit === Infinity
      ? "Unlimited clients"
      : `${config.clientLimit} client${config.clientLimit === 1 ? "" : "s"}`;
  const parts = [clients, "voice engine + drafting", "approval links"];
  if (config.autoNudges) parts.push("auto-nudges");
  if (config.whiteLabel) parts.push("white-label");
  return parts.join(" · ");
}

/**
 * The single white-label gate for client-facing pages: returns the branding
 * fields for plans that include white-label (Studio/Founding) and null
 * otherwise — stored values are IGNORED, not just hidden, on Free/Solo (SPEC §3).
 */
export function workspaceBranding(workspace: {
  plan: Plan;
  founding: boolean;
  logoUrl: string | null;
  accentColor: string | null;
}): { logoUrl: string | null; accentColor: string | null } | null {
  return effectivePlanConfig(workspace.plan, workspace.founding).whiteLabel
    ? { logoUrl: workspace.logoUrl, accentColor: workspace.accentColor }
    : null;
}

export function canCreateClient(opts: {
  plan: Plan;
  founding: boolean;
  currentClientCount: number;
}): { allowed: boolean; reason?: string } {
  const config = effectivePlanConfig(opts.plan, opts.founding);
  if (opts.currentClientCount >= config.clientLimit) {
    const reason =
      opts.plan === "free" && !opts.founding
        ? `The Free plan includes ${config.clientLimit} client. Upgrade to Solo (up to 5 clients) or Studio (unlimited) to add more.`
        : `The Solo plan includes up to ${config.clientLimit} clients. Upgrade to Studio for unlimited clients.`;
    return { allowed: false, reason };
  }
  return { allowed: true };
}
