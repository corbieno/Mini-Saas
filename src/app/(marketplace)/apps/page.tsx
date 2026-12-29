import Link from "next/link";
import { listApps } from "@/lib/data/apps";
import { displayCoverUrl } from "@/lib/sample-listings";
import { collaboratorNamesByApp } from "@/lib/data/collaborations";
import { MarketplaceAppCard } from "@/components/marketplace/app-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatAppPrice, formatCollaboratorNames } from "@/lib/format";
import { LISTING_PLATFORMS } from "@/lib/listing-platform";
import { isSampleListing } from "@/lib/sample-catalog";
import { APP_CATEGORIES, isMarketplaceProvider } from "@/lib/types";

export const dynamic = "force-dynamic";

function marketplaceHref(params: {
  q?: string;
  category?: string;
  builtWith?: string;
  openSource?: boolean;
  selfHosted?: boolean;
}) {
  const search = new URLSearchParams();
  if (params.category && params.category !== "All") search.set("category", params.category);
  if (params.builtWith) search.set("built_with", params.builtWith);
  if (params.openSource) search.set("open_source", "1");
  if (params.selfHosted) search.set("self_hosted", "1");
  if (params.q) search.set("q", params.q);
  const query = search.toString();
  return query ? `/apps?${query}` : "/apps";
}

export default async function MarketplaceAppsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    category?: string;
    built_with?: string;
    open_source?: string;
    self_hosted?: string;
  }>;
}) {
  const params = await searchParams;
  const rawCategory = params.category || "All";
  const category = isMarketplaceProvider(rawCategory) ? "All" : rawCategory;
  const builtWith = params.built_with?.trim() || (isMarketplaceProvider(rawCategory) ? rawCategory : "");
  const openSource = params.open_source === "1" || params.open_source === "true";
  const selfHosted = params.self_hosted === "1" || params.self_hosted === "true";
  const query = params.q?.trim() ?? "";
  const apps = await listApps({ query, category, builtWith, openSource, selfHosted });
  const collaborators = await collaboratorNamesByApp(apps.map((app) => app.id));
  const shared = { q: query, category, builtWith, openSource, selfHosted };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pb-16 pt-8">
      <header className="space-y-4">
        <p className="text-sm uppercase tracking-wide text-muted-foreground">Marketplace</p>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-4xl font-semibold text-foreground">Explore apps</h1>
            <p className="text-sm text-muted-foreground">
              Browse micro-SaaS from any stack — hosted APIs, open-weight models, self-hosted tools, or no AI at all.
            </p>
          </div>
          <Button size="lg" asChild>
            <Link href="/onboarding">Submit your app</Link>
          </Button>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Category</p>
          <div className="flex flex-wrap items-center gap-3">
            {["All", ...APP_CATEGORIES].map((filter) => {
              const active = category === filter || (filter === "All" && category === "All");
              return (
                <Link key={filter} href={marketplaceHref({ ...shared, category: filter })}>
                  <Badge variant={active ? "default" : "outline"} className="cursor-pointer">
                    {filter}
                  </Badge>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Built with</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={marketplaceHref({ ...shared, builtWith: "" })}>
              <Badge variant={!builtWith ? "default" : "outline"} className="cursor-pointer">
                Any platform
              </Badge>
            </Link>
            {LISTING_PLATFORMS.map((platform) => (
              <Link key={platform} href={marketplaceHref({ ...shared, builtWith: platform })}>
                <Badge variant={builtWith === platform ? "default" : "outline"} className="cursor-pointer">
                  {platform}
                </Badge>
              </Link>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link href={marketplaceHref({ ...shared, openSource: !openSource })}>
            <Badge variant={openSource ? "default" : "outline"} className="cursor-pointer">
              Open source / open-weight
            </Badge>
          </Link>
          <Link href={marketplaceHref({ ...shared, selfHosted: !selfHosted })}>
            <Badge variant={selfHosted ? "default" : "outline"} className="cursor-pointer">
              Self-hosted
            </Badge>
          </Link>
        </div>

        <form className="flex flex-wrap gap-3" action="/apps">
          {category !== "All" ? <input type="hidden" name="category" value={category} /> : null}
          {builtWith ? <input type="hidden" name="built_with" value={builtWith} /> : null}
          {openSource ? <input type="hidden" name="open_source" value="1" /> : null}
          {selfHosted ? <input type="hidden" name="self_hosted" value="1" /> : null}
          <Input
            name="q"
            defaultValue={query}
            placeholder="Search apps, creators, platforms, or licenses"
            className="max-w-lg"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </header>

      {apps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-8 text-center text-sm text-muted-foreground">
          No apps match these filters. Once Supabase has data, they’ll render here automatically.
        </div>
      ) : (
        <section className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {apps.map((app) => (
            <MarketplaceAppCard
              key={app.id}
              title={app.title}
              description={app.summary ?? ""}
              category={app.category}
              creator={app.creator_name ?? ""}
              price={formatAppPrice(app.price, app.pricing_model)}
              href={`/apps/${app.slug}`}
              imageUrl={displayCoverUrl(app)}
              showImage
              tags={app.tags}
              builtWith={app.built_with}
              noAi={app.no_ai}
              sourceKind={app.source_kind}
              hostingModel={app.hosting_model}
              collaborationWith={formatCollaboratorNames(collaborators.get(app.id) ?? [])}
              sample={isSampleListing(app)}
            />
          ))}
        </section>
      )}
    </main>
  );
}
