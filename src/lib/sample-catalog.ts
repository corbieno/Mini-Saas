/** Seeded demo listings. These are examples, not live products buyers are paying for. */
export const DEMO_LISTING_IDS = new Set([
  "10000000-0000-4000-8000-000000000001",
  "10000000-0000-4000-8000-000000000002",
  "10000000-0000-4000-8000-000000000003",
  "10000000-0000-4000-8000-000000000004",
  "10000000-0000-4000-8000-000000000005",
  "10000000-0000-4000-8000-000000000006",
  "10000000-0000-4000-8000-000000000007",
  "10000000-0000-4000-8000-000000000008",
  "10000000-0000-4000-8000-000000000009",
  "10000000-0000-4000-8000-000000000010",
  "10000000-0000-4000-8000-000000000011",
  "10000000-0000-4000-8000-000000000012",
  "10000000-0000-4000-8000-000000000013",
  "10000000-0000-4000-8000-000000000014",
  "10000000-0000-4000-8000-000000000015",
  "10000000-0000-4000-8000-000000000016",
  "10000000-0000-4000-8000-000000000017",
  "10000000-0000-4000-8000-000000000018",
]);

export const DEMO_LISTING_SLUGS = new Set([
  "corbin-email-guru",
  "pipeline-pulse",
  "inbox-relay",
  "finance-sitter",
  "launch-checklist",
  "campaign-copilot",
  "grok-desk-runner",
  "timeline-scout",
  "fleet-click",
  "claude-research-desk",
  "longform-hearth",
  "claude-code-steward",
  "assistants-switchboard",
  "gpt-workflow-kit",
  "threadsmith",
  "local-llama-desk",
  "flowise-ops-pack",
  "ledger-clerk",
]);

export function isSampleListing(listing: { id?: string | null; slug?: string | null }) {
  if (listing.id?.startsWith("sample-")) return true;
  if (listing.id && DEMO_LISTING_IDS.has(listing.id)) return true;
  // Offline catalog rows reuse the seed slugs. A real listing that later takes
  // one of those slugs keeps its own id, so slug alone is not enough unless the
  // id is missing.
  if (!listing.id && listing.slug && DEMO_LISTING_SLUGS.has(listing.slug)) return true;
  return false;
}
