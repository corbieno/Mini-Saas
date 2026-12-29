import {
  inferBuiltWithFromTags,
  isOpenSourceListing,
  isSelfHostedListing,
  listingMatchesBuiltWith,
} from "./listing-platform.ts";
import { isMarketplaceProvider, PUBLIC_APP_STATUSES, type MarketplaceApp } from "./types.ts";

export type SampleListing = MarketplaceApp;

const SAMPLE_COVERS: Record<string, string> = {
  "finance-sitter": "/samples/covers/finance-sitter.svg",
  "pipeline-pulse": "/samples/covers/pipeline-pulse.svg",
  "inbox-relay": "/samples/covers/inbox-relay.svg",
  "corbin-email-guru": "/samples/covers/corbin-email-guru.svg",
  stageboard: "/samples/covers/stageboard.svg",
  "launch-checklist": "/samples/covers/launch-checklist.svg",
  "campaign-copilot": "/samples/covers/campaign-copilot.svg",
  "grok-desk-runner": "/samples/covers/grok-desk-runner.svg",
  "timeline-scout": "/samples/covers/timeline-scout.svg",
  "fleet-click": "/samples/covers/fleet-click.svg",
  "claude-research-desk": "/samples/covers/claude-research-desk.svg",
  "longform-hearth": "/samples/covers/longform-hearth.svg",
  "claude-code-steward": "/samples/covers/claude-code-steward.svg",
  "assistants-switchboard": "/samples/covers/assistants-switchboard.svg",
  "gpt-workflow-kit": "/samples/covers/gpt-workflow-kit.svg",
  threadsmith: "/samples/covers/threadsmith.svg",
  "local-llama-desk": "/samples/covers/local-llama-desk.svg",
  "flowise-ops-pack": "/samples/covers/flowise-ops-pack.svg",
  "ledger-clerk": "/samples/covers/ledger-clerk.svg",
};

const CATEGORY_COVERS: Record<string, string> = {
  Finance: "/samples/covers/category-finance.svg",
  "Sales Ops": "/samples/covers/category-sales-ops.svg",
  Marketing: "/samples/covers/category-marketing.svg",
  Operations: "/samples/covers/category-operations.svg",
  Inbox: "/samples/covers/category-inbox.svg",
};

const CREATOR_LOGOS: Record<string, string> = {
  "corbin fields studio": "/samples/logos/corbin-fields-studio.svg",
  "summit automations": "/samples/logos/summit-automations.svg",
  "analog futures": "/samples/logos/analog-futures.svg",
  "northwind studio": "/samples/logos/northwind-studio.svg",
  "nightshift agents": "/samples/logos/nightshift-agents.svg",
  "hearth context": "/samples/logos/hearth-context.svg",
  "prompt foundry": "/samples/logos/prompt-foundry.svg",
};

const SPARE_LOGOS = [
  "/samples/logos/willow-desk.svg",
  "/samples/logos/harbor-note.svg",
  "/samples/logos/lumen-yard.svg",
];

function listing(
  partial: Omit<
    SampleListing,
    | "currency"
    | "status"
    | "cover_image_path"
    | "cover_image_url"
    | "gallery_images"
    | "pricing_model"
    | "built_with"
    | "no_ai"
    | "source_kind"
    | "repository_url"
    | "license"
    | "hosting_model"
    | "fee_plan"
    | "delivery_ready"
  > & {
    pricing_model?: string;
    built_with?: string[];
    no_ai?: boolean;
    source_kind?: SampleListing["source_kind"];
    repository_url?: string | null;
    license?: string | null;
    hosting_model?: SampleListing["hosting_model"];
    fee_plan?: SampleListing["fee_plan"];
  },
): SampleListing {
  const noAi = Boolean(partial.no_ai);
  return {
    currency: "usd",
    status: "approved",
    pricing_model: partial.pricing_model ?? "subscription",
    cover_image_path: null,
    cover_image_url: null,
    gallery_images: [],
    ...partial,
    no_ai: noAi,
    built_with: noAi ? [] : (partial.built_with ?? inferBuiltWithFromTags(partial.tags)),
    source_kind: partial.source_kind ?? null,
    repository_url: partial.repository_url ?? null,
    license: partial.license ?? null,
    hosting_model: partial.hosting_model ?? null,
    fee_plan: partial.fee_plan ?? "percent",
    delivery_ready: false,
  };
}

/** Offline stand-in for the seeded marketplace. Used only when Supabase cannot answer. */
export const SAMPLE_LISTINGS: SampleListing[] = [
  listing({
    id: "10000000-0000-4000-8000-000000000004",
    title: "Finance Sitter",
    slug: "finance-sitter",
    fee_plan: "ad_option",
    category: "Finance",
    summary: "Daily cash intel + anomaly detection for small biz owners. Connects to Stripe, Mercury, QuickBooks.",
    description: "Watch cash, flag anomalies, and email a morning briefing your bookkeeper can trust.",
    price: 49,
    featured: true,
    tags: ["Forecasting", "Alerts"],
    creator_id: "00000000-0000-4000-8000-000000000004",
    creator_name: "Northwind Studio",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000002",
    title: "Pipeline Pulse",
    slug: "pipeline-pulse",
    category: "Sales Ops",
    summary: "Turns CRM noise into prioritized revenue plays—auto syncs back to HubSpot & Salesforce.",
    description: "Score inbound leads, push next-best actions to Slack, and write activity back to your CRM.",
    price: 29,
    featured: true,
    tags: ["Lead Scoring", "CRM", "Slack Alerts"],
    creator_id: "00000000-0000-4000-8000-000000000002",
    creator_name: "Summit Automations",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000003",
    title: "Inbox Relay",
    slug: "inbox-relay",
    category: "Inbox",
    summary: "AI concierge that triages founder inboxes, drafts replies, and books meetings automatically.",
    description: "Connect Gmail or Outlook, set routing rules, and let Relay draft replies you approve in one click.",
    price: 19,
    featured: true,
    tags: ["Gmail", "Outlook"],
    creator_id: "00000000-0000-4000-8000-000000000003",
    creator_name: "Analog Futures",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000001",
    title: "Corbin Email Guru",
    slug: "corbin-email-guru",
    category: "Sales Ops",
    summary: "Account-based outreach for NICE teams.",
    description: "Compose personalized sequences, import contacts, and schedule cadences for account-based outreach.",
    price: 39,
    featured: true,
    tags: ["Gmail", "Outlook", "Cadence"],
    creator_id: "00000000-0000-4000-8000-000000000001",
    creator_name: "Corbin Fields Studio",
  }),
  listing({
    id: "sample-stageboard",
    title: "Stageboard",
    slug: "stageboard",
    category: "Sales Ops",
    summary: "Tracks all sales and onboarding for the sales department or anyone else that would like to view it.",
    description: "A shared board for sales and onboarding work, so the team can see what is moving and what still needs an owner.",
    price: 2,
    featured: false,
    tags: [],
    creator_id: null,
    creator_name: null,
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000005",
    title: "Launch Checklist",
    slug: "launch-checklist",
    category: "Operations",
    summary: "Ship-day runbooks that assign owners, ping Slack, and close the loop automatically.",
    description: "Turn tribal launch knowledge into a repeatable checklist with reminders and audit history.",
    price: 15,
    featured: false,
    tags: ["Slack", "Runbooks"],
    creator_id: "00000000-0000-4000-8000-000000000002",
    creator_name: "Summit Automations",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000006",
    title: "Campaign Copilot",
    slug: "campaign-copilot",
    category: "Marketing",
    summary: "Brief-to-brief copy drafts and UTM hygiene for lean marketing teams.",
    description: "Generate on-brand variants, keep UTMs consistent, and export to your ESP.",
    price: 25,
    featured: false,
    tags: ["Copy", "UTM"],
    creator_id: "00000000-0000-4000-8000-000000000003",
    creator_name: "Analog Futures",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000007",
    title: "Grok Desk Runner",
    slug: "grok-desk-runner",
    category: "Operations",
    summary: "Desktop agent that watches a folder, reasons with Grok, and clicks through local apps for you.",
    description: "Point Grok Desk Runner at a drop folder or inbox. Grok classifies each item and runs the click-path with an audit log.",
    price: 39,
    featured: true,
    tags: ["Grok", "Desktop", "Agents"],
    creator_id: "00000000-0000-4000-8000-000000000005",
    creator_name: "Nightshift Agents",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000008",
    title: "Timeline Scout",
    slug: "timeline-scout",
    category: "Marketing",
    summary: "Live-web Grok agent that briefs Slack on competitors, launches, and breaking threads.",
    description: "Scout watches the open web and your competitor list, then posts a short briefing.",
    price: 29,
    featured: true,
    tags: ["Grok", "Monitoring", "Slack"],
    creator_id: "00000000-0000-4000-8000-000000000005",
    creator_name: "Nightshift Agents",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000009",
    title: "Fleet Click",
    slug: "fleet-click",
    category: "Operations",
    summary: "Multi-step desktop runbooks: Grok plans the path, a local runner executes it.",
    description: "Record a multi-app workflow once and replay it as a runbook with checkpoints.",
    price: 45,
    featured: false,
    tags: ["Grok", "RPA", "Desktop"],
    creator_id: "00000000-0000-4000-8000-000000000005",
    creator_name: "Nightshift Agents",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000010",
    title: "Claude Research Desk",
    slug: "claude-research-desk",
    category: "Operations",
    summary: "Long-context literature review — drop PDFs, get cited briefs you can hand to a client.",
    description: "Upload papers and notes, then get a cited brief with claims, counterpoints, and open questions.",
    price: 39,
    featured: true,
    tags: ["Claude", "Research", "PDF"],
    creator_id: "00000000-0000-4000-8000-000000000006",
    creator_name: "Hearth Context",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000011",
    title: "Longform Hearth",
    slug: "longform-hearth",
    category: "Marketing",
    summary: "Brand-voice writing studio with Claude projects, style cards, and editorial memory.",
    description: "Draft long-form pages in a saved brand voice and score drift against the style card.",
    price: 25,
    featured: true,
    tags: ["Claude", "Writing", "Brand"],
    creator_id: "00000000-0000-4000-8000-000000000006",
    creator_name: "Hearth Context",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000012",
    title: "Claude Code Steward",
    slug: "claude-code-steward",
    category: "Operations",
    summary: "PR review and refactor suggestions from Claude, posted back to GitHub.",
    description: "Review diffs against architecture notes and suggest patches. A person still merges.",
    price: 49,
    featured: false,
    tags: ["Claude", "Code", "GitHub"],
    creator_id: "00000000-0000-4000-8000-000000000006",
    creator_name: "Hearth Context",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000013",
    title: "Assistants Switchboard",
    slug: "assistants-switchboard",
    category: "Inbox",
    summary: "Route customer intents to the right OpenAI Assistant with shared memory across threads.",
    description: "Classify an inbound ticket, pick a specialist assistant, and keep one thread for the buyer.",
    price: 32,
    featured: true,
    tags: ["OpenAI", "Assistants", "Support"],
    creator_id: "00000000-0000-4000-8000-000000000007",
    creator_name: "Prompt Foundry",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000014",
    title: "GPT Workflow Kit",
    slug: "gpt-workflow-kit",
    category: "Sales Ops",
    summary: "Visual builder for GPT + function-calling workflows into HubSpot, Slack, and Sheets.",
    description: "Build a GPT workflow with retries, budget caps, and a run history sales ops can audit.",
    price: 27,
    featured: true,
    tags: ["OpenAI", "GPT", "Workflows"],
    creator_id: "00000000-0000-4000-8000-000000000007",
    creator_name: "Prompt Foundry",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000015",
    title: "Threadsmith",
    slug: "threadsmith",
    category: "Inbox",
    summary: "Custom GPT that drafts, tags, and files support threads without leaving the helpdesk.",
    description: "Draft replies, apply tags, and suggest macros. Nothing sends until a person approves.",
    price: 22,
    featured: false,
    tags: ["OpenAI", "GPT", "Inbox"],
    creator_id: "00000000-0000-4000-8000-000000000007",
    creator_name: "Prompt Foundry",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000016",
    title: "Local Llama Desk",
    slug: "local-llama-desk",
    category: "Inbox",
    summary: "Self-hosted inbox helper that runs Llama through Ollama on the buyer's machine.",
    description: "Install the desk, point it at a local Ollama runtime, and keep drafts on hardware you control.",
    price: 19,
    featured: true,
    tags: ["Inbox", "Local"],
    creator_id: "00000000-0000-4000-8000-000000000008",
    creator_name: "Open Bench",
    built_with: ["Llama", "Ollama"],
    source_kind: "open_weight",
    repository_url: "https://github.com/example/local-llama-desk",
    license: "Llama 3 Community License",
    hosting_model: "self_hosted",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000017",
    title: "Flowise Ops Pack",
    slug: "flowise-ops-pack",
    category: "Operations",
    summary: "Open source n8n and Flowise recipes for ops teams that want to host the workflows themselves.",
    description: "Import the recipes into Flowise or n8n, or use the hosted workspace. A paid plan covers hosted runs.",
    price: 15,
    featured: true,
    tags: ["Runbooks"],
    creator_id: "00000000-0000-4000-8000-000000000008",
    creator_name: "Open Bench",
    built_with: ["Flowise", "n8n"],
    source_kind: "open_source",
    repository_url: "https://github.com/example/flowise-ops-pack",
    license: "Apache-2.0",
    hosting_model: "both",
  }),
  listing({
    id: "10000000-0000-4000-8000-000000000018",
    title: "Ledger Clerk",
    slug: "ledger-clerk",
    category: "Finance",
    summary: "Spreadsheet-style close checklist with no model calls.",
    description: "Assign owners, collect receipts, and export a close pack. This listing is marked No AI.",
    price: 12,
    featured: false,
    tags: ["Close", "Checklist"],
    creator_id: "00000000-0000-4000-8000-000000000008",
    creator_name: "Open Bench",
    no_ai: true,
    hosting_model: "hosted",
  }),
];

export function sampleCoverFor(slug: string, category: string) {
  return SAMPLE_COVERS[slug] ?? CATEGORY_COVERS[category] ?? "/samples/covers/category-general.svg";
}

export function coverAlt(title: string, uploaded: boolean) {
  return uploaded ? `${title} cover` : `${title} sample cover`;
}

/** Uploaded cover wins. The sample path is display-only and is not a stored upload. */
export function displayCoverUrl(app: { slug: string; category: string; cover_image_url: string | null }) {
  if (app.cover_image_url) return app.cover_image_url;
  return sampleCoverFor(app.slug, app.category);
}

export function creatorInitials(name: string | null | undefined) {
  const parts = (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function sampleLogoFor(name: string | null | undefined) {
  const key = name?.trim().toLowerCase() ?? "";
  if (!key) return null;
  if (CREATOR_LOGOS[key]) return CREATOR_LOGOS[key];
  let hash = 0;
  for (const char of key) hash = (hash + char.charCodeAt(0)) % SPARE_LOGOS.length;
  return SPARE_LOGOS[hash] ?? null;
}

export function filterSampleListings(
  filters: {
    query?: string;
    category?: string;
    builtWith?: string;
    openSource?: boolean;
    selfHosted?: boolean;
    featured?: boolean;
    status?: string;
  } = {},
) {
  const status = filters.status?.trim();
  const category = filters.category?.trim();
  const builtWith = filters.builtWith?.trim() || (category && isMarketplaceProvider(category) ? category : "");
  const search = filters.query?.trim().toLowerCase() ?? "";

  return SAMPLE_LISTINGS.filter((app) => {
    if (status && status !== "all") {
      if (app.status !== status) return false;
    } else if (!(PUBLIC_APP_STATUSES as readonly string[]).includes(app.status)) {
      return false;
    }
    if (filters.featured && !app.featured) return false;
    if (category && category !== "All" && !isMarketplaceProvider(category) && app.category !== category) {
      return false;
    }
    if (builtWith && !listingMatchesBuiltWith(app, builtWith)) return false;
    if (filters.openSource && !isOpenSourceListing(app.source_kind)) return false;
    if (filters.selfHosted && !isSelfHostedListing(app.hosting_model)) return false;
    if (!search) return true;
    const haystack = [
      app.title,
      app.summary ?? "",
      app.category,
      app.creator_name ?? "",
      app.license ?? "",
      ...app.tags,
      ...app.built_with,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(search);
  }).sort((a, b) => Number(b.featured) - Number(a.featured));
}

export function sampleListingBySlug(slug: string) {
  return SAMPLE_LISTINGS.find((app) => app.slug === slug) ?? null;
}

export function sampleCoverSlugs() {
  return Object.keys(SAMPLE_COVERS);
}
