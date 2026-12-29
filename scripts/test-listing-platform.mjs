import assert from "node:assert/strict";
import test from "node:test";
import {
  inferBuiltWithFromTags,
  isSafeHttpUrl,
  listingMatchesBuiltWith,
  listingPlatformWriteFromForm,
  readListingPlatformWrite,
  resolveBuiltWith,
  visibleListingTags,
} from "../src/lib/listing-platform.ts";

test("maps legacy platform tags, including GPT to OpenAI", () => {
  assert.deepEqual(inferBuiltWithFromTags(["Grok", "Desktop"]), ["Grok"]);
  assert.deepEqual(inferBuiltWithFromTags(["GPT", "Workflows"]), ["OpenAI"]);
  assert.deepEqual(inferBuiltWithFromTags(["Gmail", "Outlook"]), []);
  assert.deepEqual(resolveBuiltWith({ built_with: [], tags: ["Claude"] }), ["Claude"]);
  assert.deepEqual(resolveBuiltWith({ built_with: ["Llama"], tags: ["Claude"] }), ["Llama"]);
  assert.deepEqual(resolveBuiltWith({ no_ai: true, tags: ["Grok"] }), []);
});

test("accepts listed platforms, custom names, and No AI", () => {
  const listed = readListingPlatformWrite({ built_with: ["llama", "Ollama", "My Runtime"] });
  assert.equal(listed.ok, true);
  assert.deepEqual(listed.value.built_with, ["Llama", "Ollama", "My Runtime"]);

  const noAi = listingPlatformWriteFromForm({
    builtWith: [],
    noAi: true,
    sourceKind: "",
    repositoryUrl: "",
    license: "",
    hostingModel: "",
  });
  assert.equal(noAi.ok, true);
  assert.equal(noAi.value.no_ai, true);
  assert.deepEqual(noAi.value.built_with, []);
});

test("rejects No AI plus platforms, unsafe URLs, and long licenses", () => {
  assert.equal(readListingPlatformWrite({ no_ai: true, built_with: ["Grok"] }).ok, false);
  assert.equal(isSafeHttpUrl("https://github.com/example/app"), true);
  assert.equal(isSafeHttpUrl("http://gitlab.example/app"), true);
  assert.equal(isSafeHttpUrl("javascript:alert(1)"), false);
  assert.equal(isSafeHttpUrl("https://user:pass@github.com/example/app"), false);
  assert.equal(readListingPlatformWrite({ repository_url: "javascript:alert(1)" }).error, "Repository URL must be a public http(s) link.");
  assert.equal(readListingPlatformWrite({ license: "x".repeat(81) }).ok, false);
  assert.equal(readListingPlatformWrite({ source_kind: "closed" }).ok, false);
  assert.equal(readListingPlatformWrite({ hosting_model: "saas" }).ok, false);
});

test("hides platform names from leftover tags and matches built-with filters", () => {
  assert.deepEqual(visibleListingTags(["Grok", "Desktop", "Agents"], ["Grok"]), ["Desktop", "Agents"]);
  assert.equal(
    listingMatchesBuiltWith({ built_with: [], tags: ["GPT"], no_ai: false }, "OpenAI"),
    true,
  );
});
