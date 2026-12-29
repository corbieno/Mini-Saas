import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  creatorInitials,
  displayCoverUrl,
  filterSampleListings,
  sampleCoverFor,
  sampleCoverSlugs,
  sampleListingBySlug,
  sampleLogoFor,
} from "../src/lib/sample-listings.ts";

test("an uploaded cover wins over the sample cover", () => {
  const uploaded = "https://example.supabase.co/storage/v1/object/sign/listing-images/cover.png?token=abc";
  assert.equal(
    displayCoverUrl({ slug: "finance-sitter", category: "Finance", cover_image_url: uploaded }),
    uploaded,
  );
  assert.equal(
    displayCoverUrl({ slug: "finance-sitter", category: "Finance", cover_image_url: null }),
    "/samples/covers/finance-sitter.svg",
  );
});

test("unknown listings fall back to a category cover, then a general cover", () => {
  assert.equal(sampleCoverFor("new-finance-app", "Finance"), "/samples/covers/category-finance.svg");
  assert.equal(sampleCoverFor("new-app", "Something Else"), "/samples/covers/category-general.svg");
});

test("sample listings never pretend a sample path was uploaded", () => {
  const listing = sampleListingBySlug("pipeline-pulse");
  assert.ok(listing);
  assert.equal(listing.cover_image_path, null);
  assert.equal(listing.cover_image_url, null);
  assert.deepEqual(listing.gallery_images, []);
});

test("known studios get their own logo, and other names get a stable spare or initials", () => {
  assert.equal(sampleLogoFor("Northwind Studio"), "/samples/logos/northwind-studio.svg");
  assert.equal(sampleLogoFor("Summit Automations"), "/samples/logos/summit-automations.svg");
  const spare = sampleLogoFor("Willow Bench");
  assert.ok(spare?.startsWith("/samples/logos/"));
  assert.equal(sampleLogoFor("Willow Bench"), spare);
  assert.equal(sampleLogoFor(""), null);
  assert.equal(creatorInitials("Northwind Studio"), "NS");
  assert.equal(creatorInitials("Analog"), "AN");
  assert.equal(creatorInitials(""), "?");
});

test("offline catalog filters like the marketplace and includes Stageboard", () => {
  const finance = filterSampleListings({ category: "Finance" });
  assert.deepEqual(
    finance.map((app) => app.slug),
    ["finance-sitter", "ledger-clerk"],
  );
  const grok = filterSampleListings({ category: "Grok" });
  assert.ok(grok.every((app) => app.tags.includes("Grok")));
  assert.ok(grok.length >= 3);
  const search = filterSampleListings({ query: "stageboard" });
  assert.equal(search[0]?.slug, "stageboard");
  assert.equal(sampleListingBySlug("stageboard")?.price, 2);
});

test("every seeded listing slug has a sample cover file", async () => {
  const seed = await readFile(new URL("../supabase/seed.sql", import.meta.url), "utf8");
  const slugs = [...seed.matchAll(/'([a-z0-9-]+)',\n\s+'(Sales Ops|Marketing|Operations|Finance|Inbox)'/g)].map((match) => match[1]);
  assert.ok(slugs.includes("finance-sitter"));
  assert.ok(slugs.includes("threadsmith"));
  const covers = new Set(sampleCoverSlugs());
  for (const slug of slugs) {
    assert.equal(covers.has(slug), true, `missing sample cover for ${slug}`);
    await readFile(new URL(`../public/samples/covers/${slug}.svg`, import.meta.url));
  }
  await readFile(new URL("../public/samples/covers/stageboard.svg", import.meta.url));
  await readFile(new URL("../public/samples/README.md", import.meta.url));
});
