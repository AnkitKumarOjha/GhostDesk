// Shared demo content for public surfaces — the hero composition, the
// screenshot staging route, and the /demo-approval live demo (D1.6). Real,
// human-sounding content (no lorem); a single source so all three match.

export const DEMO_CLIENT = {
  name: "Maya Chen",
  headline: "Founder, Hirelight · bootstrapped to $1M ARR",
  workspaceName: "Inkwell Studio",
} as const;

export const DEMO_POST_TEXT = `We turned down our biggest deal last quarter. $84k, one customer, custom everything.

Saying no felt terrible for about a day. Then three product bets we'd parked suddenly had room to ship.

What would you cut if your roadmap had to fit on an index card?`;

// A second short post for the dashboard pipeline mock.
export const DEMO_PIPELINE = [
  { client: "Maya Chen", title: "We turned down our biggest deal…", status: "In review" },
  { client: "Dev Patel", title: "Why we don't do paid ads", status: "Approved" },
  { client: "Maya Chen", title: "The hire that failed the take-home", status: "Draft" },
] as const;
