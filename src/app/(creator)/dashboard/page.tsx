import Link from "next/link";
import { CreateAppDialog, EditAppDialog } from "@/components/creator/create-app-dialog";
import { StatCard } from "@/components/creator/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isAdOptionAvailable } from "@/lib/ads/config";
import { listCreatorApps } from "@/lib/data/apps";
import { listCreatorPurchases, purchaseAppTitle } from "@/lib/data/purchases";
import { getPlatformFeeSetting } from "@/lib/platform-fee";
import { collaboratorNamesByApp, loadCollaborationOverview } from "@/lib/data/collaborations";
import {
  ensureCreatorForUser,
  getAuthUser,
  getCreatorForUser,
  getCreatorMetrics,
  listCreatorPayouts,
  refreshCreatorStripeStatus,
} from "@/lib/data/creators";
import { formatAppPrice, formatCollaboratorNames, formatDateLabel, formatUsd } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CreatorDashboardPage() {
  const user = await getAuthUser();
  const loaded = user ? ((await getCreatorForUser(user.id)) ?? (await ensureCreatorForUser(user))) : null;
  const creator = loaded ? await refreshCreatorStripeStatus(loaded) : null;
  const metrics = await getCreatorMetrics();
  const apps = creator ? await listCreatorApps(creator.id) : [];
  const purchases = creator ? await listCreatorPurchases(creator.id) : [];
  const collaborations = creator ? await loadCollaborationOverview(creator.id) : null;
  const collaboratorNames = await collaboratorNamesByApp(apps.map((app) => app.id));
  const payouts = creator ? await listCreatorPayouts(creator.id) : [];
  const nextPayout = metrics.next_payout ?? payouts[0] ?? null;
  const stripeReady = Boolean(creator?.transfers_enabled || creator?.payouts_enabled);
  const feeSetting = getPlatformFeeSetting();
  const platformFeePercent = feeSetting.ok ? feeSetting.percent : null;
  const adOptionAvailable = isAdOptionAvailable();
  const profileHref = apps[0] ? `/apps/${apps[0].slug}` : "/apps";

  const stats = [
    { label: "Creator MRR", value: formatUsd(metrics.mrr, "$0") },
    { label: "Active purchases", value: String(metrics.active_installs) },
    { label: platformFeePercent != null ? `Platform fee ${platformFeePercent}%` : "Platform fee", value: platformFeePercent != null ? `${platformFeePercent}%` : "Not set" },
  ];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pb-16 pt-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-wide text-slate-500">Creator console</p>
          <h1 className="text-4xl font-semibold text-slate-900">
            {creator?.workspace_name ? creator.workspace_name : "Dashboard"}
          </h1>
          <p className="text-sm text-slate-600">
            {user?.email ?? "Sign in to see live payouts, installs, and listings."}
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" asChild>
            <Link href="/dashboard/collaborations">Collaborations</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={profileHref}>View marketplace profile</Link>
          </Button>
          <CreateAppDialog platformFeePercent={platformFeePercent} adOptionAvailable={adOptionAvailable} />
        </div>
      </header>

      {!stripeReady ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-950">
          Connect Stripe to receive payouts.{" "}
          <Link href="/onboarding" className="font-medium underline">
            Continue onboarding
          </Link>
        </div>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Collaborations</h2>
            <p className="text-sm text-slate-600">
              {collaborations?.ok
                ? collaborations.data.settings.suggestions_enabled
                  ? "You are opted in. A request stays private until the other creator accepts."
                  : "You are opted out, so other creators cannot send you requests."
                : (collaborations?.error ?? "Sign in to see collaboration suggestions.")}
            </p>
          </div>
          <Button variant="outline" asChild>
            <Link href="/dashboard/collaborations">Review suggestions</Link>
          </Button>
        </div>
        {collaborations?.ok ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <StatCard label="Suggestions" value={String(collaborations.data.suggestions.length)} />
            <StatCard label="Incoming" value={String(collaborations.data.incoming.length)} />
            <StatCard label="Outgoing" value={String(collaborations.data.outgoing.length)} />
            <StatCard label="Active" value={String(collaborations.data.active.length)} />
          </div>
        ) : null}
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg">Payout preview</CardTitle>
          </CardHeader>
          <CardContent>
            {nextPayout ? (
              <div className="h-48 rounded-2xl bg-gradient-to-br from-emerald-50 to-slate-50 p-6">
                <p className="text-sm text-slate-600">Next transfer</p>
                <p className="text-3xl font-semibold text-slate-900">{formatUsd(nextPayout.amount)}</p>
                <p className="text-xs text-slate-500">
                  Stripe Connect • {formatDateLabel(nextPayout.payout_date)}
                </p>
              </div>
            ) : (
              <div className="flex h-48 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                No payouts yet. Installs on your apps will show up here.
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="border-slate-200">
          <CardHeader>
            <CardTitle>Recent buyers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {purchases.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
                No purchases yet. Share your listing from the marketplace to get your first buyer.
              </div>
            ) : (
              purchases.map((purchase) => (
                <div
                  key={purchase.id}
                  className="flex items-center justify-between rounded-2xl border border-border p-3"
                >
                  <div>
                    <p className="font-medium text-foreground">{purchase.buyer_email || "Buyer"}</p>
                    <p className="text-xs text-muted-foreground">
                      {purchaseAppTitle(purchase)} · {purchase.status} · {purchase.fee_plan === "ad_option" ? "Ad Option" : `${purchase.platform_fee_percent ?? platformFeePercent ?? 20}% fee`}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">{formatUsd(purchase.creator_amount_cents / 100, "$0")}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="border-slate-200">
          <CardHeader>
            <CardTitle>Your listings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {apps.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
                You have not listed an app yet. Publish a product built on any platform to appear on the marketplace.
              </div>
            ) : (
              apps.map((app) => {
                const collaborationWith = formatCollaboratorNames(collaboratorNames.get(app.id) ?? []);
                return (
                <div
                  key={app.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 p-3"
                >
                  <div>
                    <p className="font-medium text-slate-900">{app.title}</p>
                    <p className="text-xs text-slate-500">
                      {app.category} · {app.status} · {formatAppPrice(app.price, app.pricing_model)} · {app.fee_plan === "ad_option" ? "Ad Option" : `${platformFeePercent ?? 20}% per sale`}
                      {!app.delivery_ready ? " · Delivery needed before sale" : ""}
                    </p>
                    {collaborationWith ? (
                      <p className="text-xs font-medium text-slate-700">Built in collaboration with {collaborationWith}</p>
                    ) : null}
                  </div>
                  <div className="flex gap-2">
                    <EditAppDialog app={app} platformFeePercent={platformFeePercent} adOptionAvailable={adOptionAvailable} />
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/apps/${app.slug}`}>View</Link>
                    </Button>
                  </div>
                </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
