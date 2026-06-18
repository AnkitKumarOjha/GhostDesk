// Builds a Dodo hosted static-payment-link URL with the query params Dodo
// supports (confirmed against the Dodo docs — not guessed):
//   redirect_url       — where Dodo returns the buyer after payment
//   metadata_<key>     — arbitrary metadata echoed back verbatim on the webhook
//                        (we read metadata.workspace_id there to match the buyer)
//   email              — prefills the checkout email field
// Centralized here (never hardcoded in components) so every CTA builds the same
// URL and the webhook can always match the purchase back to a workspace.
export interface BuildCheckoutUrlInput {
  /** Base static link from env, e.g. .../buy/pdt_x?quantity=1. */
  link: string;
  /** Absolute return URL (our /checkout/success). */
  redirectUrl: string;
  /** Buyer's workspace id — omitted for logged-out landing-page purchases. */
  workspaceId?: string | null;
  /** Buyer email — prefilled + carried as metadata when known (logged in). */
  email?: string | null;
}

export function buildCheckoutUrl(input: BuildCheckoutUrlInput): string {
  const url = new URL(input.link);
  url.searchParams.set("redirect_url", input.redirectUrl);
  if (input.workspaceId) {
    url.searchParams.set("metadata_workspace_id", input.workspaceId);
  }
  if (input.email) {
    url.searchParams.set("metadata_user_email", input.email);
    url.searchParams.set("email", input.email);
  }
  return url.toString();
}
