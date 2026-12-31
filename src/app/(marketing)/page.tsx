import { LandingHero } from "@/components/sections/landing-hero";
import { CategoryGrid } from "@/components/sections/category-grid";
import { ValueProps } from "@/components/sections/value-props";
import { HowItWorks } from "@/components/sections/how-it-works";
import { CtaPanel } from "@/components/sections/cta-panel";
import { MarketplaceAppCard } from "@/components/marketplace/app-card";
import { listApps } from "@/lib/data/apps";
import { formatAppPrice } from "@/lib/format";
import { displayCoverUrl } from "@/lib/sample-listings";
import { isSampleListing } from "@/lib/sample-catalog";

export const dynamic = "force-dynamic";

const categories = [
  {
    name: "Any platform",
    description: "List tools built with hosted APIs, open-weight models, or your own stack.",
    icon: "◇",
    href: "/apps",
  },
  {
    name: "Open source / open-weight",
    description: "Public repositories and licenses. Open-weight models are labeled separately from open source.",
    icon: "⌘",
    href: "/apps?open_source=1",
  },
  {
    name: "Self-hosted",
    description: "Products the buyer can run themselves, with or without a hosted plan.",
    icon: "▣",
    href: "/apps?self_hosted=1",
  },
  {
    name: "Email + Inbox",
    description: "Personalized outreach, account monitoring, and triage bots.",
    icon: "✉️",
    href: "/apps?category=Inbox",
  },
  {
    name: "Finance & Ops",
    description: "Cash visibility, payables automation, KPI snapshots.",
    icon: "💸",
    href: "/apps?category=Finance",
  },
  {
    name: "CRM + GTM",
    description: "Lead research, follow-ups, and pipeline reinforcement.",
    icon: "📈",
    href: "/apps?category=Sales Ops",
  },
];

const valueProps = [
  {
    title: "For creators",
    items: [
      { title: "Own your storefront", description: "Publish apps with pricing you control. We surface you to the right buyers." },
      { title: "Purchase records", description: "See who bought each listing and whether that purchase is still active." },
    ],
  },
  {
    title: "For buyers",
    items: [
      { title: "Clear pricing", description: "Each listing shows its price and whether it is a monthly plan, a one-time purchase, or free." },
      { title: "Account access", description: "Sign in to buy, then open My Purchases for the license key and delivery details." },
    ],
  },
];

const howItWorks = [
  { title: "Creators ship", description: "Build on our Supabase + Next.js starter or bring your own endpoints.", detail: "Deploy via Vercel or your stack." },
  { title: "Creators connect payouts", description: "Creators finish Stripe Connect onboarding before a paid listing can take checkout.", detail: "Paid checkout stays closed until payments are configured." },
  { title: "Buyers get the app", description: "After a purchase is active, the buyer opens My Purchases for the link, file, or install guide.", detail: "The platform fee is 20% per sale, unless the listing uses Ad Option." },
];

export default async function MarketingPage() {
  const apps = await listApps();
  const liveApps = apps.filter((app) => !isSampleListing(app) && app.delivery_ready);
  const featuredApps = (apps.filter((app) => app.featured).length > 0 ? apps.filter((app) => app.featured) : apps).slice(0, 3);
  const stats = [
    ...(liveApps.length > 0
      ? [{ label: liveApps.length === 1 ? "Listing for sale" : "Listings for sale", value: String(liveApps.length) }]
      : []),
    { label: "Platform fee", value: "20%" },
    { label: "Platforms", value: "Any stack" },
  ];

  return (
    <main className="space-y-20 pb-24">
      <LandingHero
        tagline="Mini SaaS • any platform welcome"
        title="The marketplace for shippable Mini SaaS products"
        description="Launch automations, prompt tools, and agentic workflows from any stack — hosted APIs, open-weight models, self-hosted apps, or no AI at all."
        primaryCta={{ label: "Browse Mini SaaS", href: "/apps" }}
        secondaryCta={{ label: "List on Mini SaaS", href: "/dashboard" }}
        stats={stats}
      />

      <CategoryGrid
        title="Discover workflows from any platform"
        caption="Start here"
        items={categories}
      />

      <section className="mx-auto w-full max-w-6xl space-y-8 px-4 sm:px-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-sm font-medium uppercase tracking-[0.16em] text-slate-500">Featured</p>
          <h2 className="text-3xl font-semibold text-slate-900">
            {featuredApps.some((app) => isSampleListing(app)) ? "Example listings" : "Featured listings"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {featuredApps.some((app) => isSampleListing(app))
              ? "These cards are examples of how a listing looks. Sample listings are not for sale and do not show real demand."
              : "Published listings from the marketplace."}
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {featuredApps.map((app) => (
            <MarketplaceAppCard
              key={app.id}
              title={app.title}
              description={app.summary ?? ""}
              category={app.category}
              creator={app.creator_name ?? ""}
              price={formatAppPrice(app.price, app.pricing_model)}
              href={`/apps/${app.slug}`}
              tags={app.tags}
              builtWith={app.built_with}
              noAi={app.no_ai}
              sourceKind={app.source_kind}
              hostingModel={app.hosting_model}
              imageUrl={displayCoverUrl(app)}
              showImage
              sample={isSampleListing(app)}
            />
          ))}
        </div>
      </section>

      <ValueProps sections={valueProps} />
      <HowItWorks steps={howItWorks} />
      <CtaPanel
        eyebrow="beta invite"
        title="Ready to list your first Mini SaaS app?"
        description="Onboard as a creator, connect Stripe payouts, add a delivery method, and publish a listing."
        primaryCta={{ label: "Start onboarding", href: "/onboarding" }}
        secondaryCta={{ label: "Talk to us", href: "mailto:hey@minisaas.app" }}
      />
    </main>
  );
}
