import { notFound } from "next/navigation";
import { MarketplaceAppCard } from "@/components/marketplace/app-card";
import { ListingGallery } from "@/components/marketplace/listing-image";
import { Badge } from "@/components/ui/badge";
import { CreatorMark } from "@/components/marketplace/creator-mark";
import { ListingAdSlot } from "@/components/marketplace/ad-slot";
import { ListingPurchasePanel } from "@/components/marketplace/listing-purchase-panel";
import { CollaborationCredit } from "@/components/marketplace/collaboration-credit";
import { getAppBySlug, listApps } from "@/lib/data/apps";
import { collaboratorNamesByApp } from "@/lib/data/collaborations";
import { displayCoverUrl } from "@/lib/sample-listings";
import { isSampleListing } from "@/lib/sample-catalog";
import { formatAppPrice, formatCollaboratorNames } from "@/lib/format";
import {
  hostingModelLabel,
  isSafeHttpUrl,
  sourceKindLabel,
  visibleListingTags,
} from "@/lib/listing-platform";

export const dynamic = "force-dynamic";

export default async function MarketplaceAppDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const app = await getAppBySlug(slug);

  if (!app) {
    notFound();
  }

  const relatedFilter = app.built_with[0]
    ? { builtWith: app.built_with[0] }
    : { category: app.category };
  const related = (await listApps(relatedFilter))
    .filter((item) => item.id !== app.id)
    .slice(0, 3);
  const extraTags = visibleListingTags(app.tags, app.built_with);
  const sourceLabel = sourceKindLabel(app.source_kind);
  const hostingLabel = hostingModelLabel(app.hosting_model);
  const repoUrl = app.repository_url && isSafeHttpUrl(app.repository_url) ? app.repository_url : null;
  const collaborators = await collaboratorNamesByApp([app.id, ...related.map((item) => item.id)]);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 pb-16 pt-8">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">{app.category}</Badge>
          {isSampleListing(app) ? <Badge variant="secondary">Example</Badge> : null}
        </div>
        <h1 className="text-4xl font-semibold text-foreground">{app.title}</h1>
        <p className="text-lg text-muted-foreground">{app.summary}</p>
        <p className="text-sm text-muted-foreground">
          <CreatorMark name={app.creator_name} />
        </p>
        <CollaborationCredit names={collaborators.get(app.id) ?? []} />
      </div>

      <ListingPurchasePanel listing={app} />

      <ListingAdSlot feePlan={app.fee_plan} />

      <ListingGallery title={app.title} coverUrl={displayCoverUrl(app)} gallery={app.gallery_images} />

      {app.description ? <p className="text-base leading-7 text-foreground">{app.description}</p> : null}

      <section className="space-y-3 rounded-2xl border border-border p-5">
        <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Built with</h2>
        <p className="text-sm text-foreground">
          {app.no_ai ? "No AI" : app.built_with.length > 0 ? app.built_with.join(" · ") : "Not specified"}
        </p>
        {sourceLabel || app.license || repoUrl || hostingLabel ? (
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {sourceLabel ? (
              <div>
                <dt className="text-muted-foreground">Source</dt>
                <dd>{sourceLabel}</dd>
              </div>
            ) : null}
            {app.license ? (
              <div>
                <dt className="text-muted-foreground">License</dt>
                <dd>{app.license}</dd>
              </div>
            ) : null}
            {hostingLabel ? (
              <div>
                <dt className="text-muted-foreground">Hosting</dt>
                <dd>{hostingLabel}</dd>
              </div>
            ) : null}
            {repoUrl ? (
              <div>
                <dt className="text-muted-foreground">Repository</dt>
                <dd>
                  <a href={repoUrl} className="underline" rel="noreferrer" target="_blank">
                    {repoUrl}
                  </a>
                </dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </section>

      {extraTags.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {extraTags.map((tag) => (
            <Badge key={tag} variant="secondary">
              {tag}
            </Badge>
          ))}
        </div>
      ) : null}

      {related.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-foreground">Related apps</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            {related.map((item) => (
              <MarketplaceAppCard
                key={item.id}
                title={item.title}
                description={item.summary ?? ""}
                category={item.category}
                creator={item.creator_name ?? ""}
                price={formatAppPrice(item.price, item.pricing_model)}
                href={`/apps/${item.slug}`}
                imageUrl={displayCoverUrl(item)}
                showImage
                tags={item.tags}
                builtWith={item.built_with}
                noAi={item.no_ai}
                sourceKind={item.source_kind}
                hostingModel={item.hosting_model}
                collaborationWith={formatCollaboratorNames(collaborators.get(item.id) ?? [])}
                sample={isSampleListing(item)}
              />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
