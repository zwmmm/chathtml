import assert from "node:assert/strict";
import { mkdtemp, mkdir, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CardStore } from "../server/cards";
import { transformReply } from "../client/references";

test("registration snapshots a file, serializes concurrent versions and isolates sessions", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "chathtml-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new CardStore(root);
  const source = store.sourceDirectory("alpha");
  await mkdir(source, { recursive: true });
  await writeFile(join(source, "plan.html"), '<div id="plan">original</div>');
  const first = await store.register("alpha", { path: "plan.html" });
  await rename(join(source, "plan.html"), join(source, "renamed.html"));
  assert.match((await new CardStore(root).read("alpha", first)).html, /original/);
  await assert.rejects(store.read("beta", first));
  await assert.rejects(store.read("alpha", { ...first, key: "a".repeat(64) }));

  await writeFile(join(root, "outside.html"), "<div>outside</div>");
  await symlink(join(root, "outside.html"), join(source, "escape.html"));
  await assert.rejects(store.register("alpha", { path: "escape.html" }));
  await assert.rejects(store.register("alpha", { path: "../outside.html" }));
  await assert.rejects(store.register("alpha", { html: "你".repeat(350_000) }));
  await assert.rejects(store.register("alpha", { path: "renamed.html", html: "<p>two</p>" }));
  const versions = await Promise.all([
    store.register("alpha", { path: "renamed.html", id: first.id }),
    store.register("alpha", { html: "<div>third</div>", id: first.id }),
  ]);
  assert.deepEqual(versions.map(({ version }) => version), [2, 3]);
});

test("state stays private, replaces the snapshot, and rejects stale or oversized writes", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "chathtml-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new CardStore(root);
  const first = await store.register("alpha", { id: "plan", html: "<div>first</div>" });
  const other = await store.register("alpha", { id: "other", html: "<div>other</div>" });
  const secondSession = await store.register("beta", { id: "plan", html: "<div>first</div>" });
  await store.save("alpha", first, { modelContent: { seats: 25 }, privateContent: { tab: 2 } });
  assert.deepEqual(await store.modelState("alpha", "plan"), { version: 1, modelContent: { seats: 25 } });
  assert.equal((await store.read("alpha", other)).state, null);
  assert.equal((await store.read("beta", secondSession)).state, null);
  for (let seats = 1; seats <= 20; seats++) {
    await store.save("alpha", first, { modelContent: { seats } });
  }
  assert.deepEqual((await new CardStore(root).read("alpha", first)).state,
    { modelContent: { seats: 20 }, privateContent: null });
  await assert.rejects(store.save("alpha", first, { privateContent: "你".repeat(6_000) }));
  await assert.rejects(store.save("alpha", first, { privateContent: "data:image/png;base64,xyz" }));
  const second = await store.register("alpha", { id: "plan", html: "<div>second</div>" });
  assert.equal((await store.read("alpha", second)).state, null);
  await assert.rejects(store.save("alpha", first, { modelContent: 30 }));
  assert.deepEqual(await store.modelState("alpha", "plan"), { version: 1, modelContent: { seats: 20 } });
  await store.remove("alpha");
  await assert.rejects(store.read("alpha", first));
  assert.equal((await store.read("beta", secondSession)).state, null);
});

test("only standalone complete references outside Markdown code are transformed", () => {
  const reference = '::chathtml{"id":"plan","version":1,"key":"' + "a".repeat(64) + '"}';
  const sample = "## Before\n\n````text\n```\n" + reference + "\n````\n"
    + "    " + reference + "\n\n<!--\n" + reference + "\n-->\n\n"
    + reference + "\n\n**After**";
  assert.deepEqual(transformReply(sample, "streaming"), transformReply(sample, "complete"));
  assert.deepEqual(transformReply(sample, "complete")?.items.map((item) => item.kind),
    ["markdown", "card", "markdown"]);
  assert.equal(transformReply('::chathtml{"id":"plan","version":1}', "complete"), undefined);
  assert.equal(transformReply("here " + reference, "complete"), undefined);
  assert.equal(transformReply("~~start\n" + reference + "\nend~~", "complete"), undefined);
  assert.equal(transformReply("| cell |\n| --- |\n" + reference, "complete"), undefined);
  const linked = reference.slice(0, -1) + ',"title":"[方案](#plan)"}';
  const output = transformReply("[前][link]\n\n" + linked + "\n\n[后][link]\n\n[link]: /target", "complete");
  assert.deepEqual(output?.items.map((item) => item.kind), ["markdown", "card", "markdown"]);
  assert.match(JSON.stringify(output?.items[0].data), /link\]: \/target/);
});

test("streaming references show one pending card until the key and closing brace arrive", () => {
  const ref = '::chathtml{"id":"plan","version":1,"key":"' + "b".repeat(64) + '","title":"[方案](#a)"}';
  const pending = { type: "plugin", kind: "card", version: 1, data: { pending: true } };
  for (let length = 2; length < ref.length; length++) {
    const partial = ref.slice(0, length);
    const items = transformReply("前文\n\n" + partial, "streaming")?.items;
    assert.deepEqual(items?.map((item) => item.kind), ["markdown", "card"], partial);
    assert.deepEqual(items?.[1], pending);
    assert.equal(transformReply(partial, "complete"), undefined);
  }
  assert.deepEqual(transformReply(ref, "streaming"), transformReply(ref, "complete"));
  assert.deepEqual(transformReply(ref + "\n\n后文\n\n::chathtml{", "streaming")?.items.map(item => item.kind),
    ["card", "markdown", "card"]);
  for (const text of ["普通 ::chathtml{", "```\n::chathtml{", "> ::chathtml{", "    ::chathtml{", "::chathtml 示例"]) {
    assert.equal(transformReply(text, "streaming"), undefined);
  }
});

test("follow-up delivery reserves the request before send and keeps one receipt across reloads", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "chathtml-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new CardStore(root);
  const card = await store.register("original", { id: "plan", html: "<div>original</div>" });
  const seen: string[] = [];
  const deliver = async (prompt: string) => { seen.push(prompt); return "sent" as const; };
  const message = { prompt: "Calculate the annual fee." };
  await assert.rejects(store.send("another", card, "request-1", message, deliver));
  await Promise.all([
    store.send("original", card, "request-1", message, deliver),
    store.send("original", card, "request-1", message, deliver),
  ]);
  await new CardStore(root).send("original", card, "request-1", message, deliver);
  await assert.rejects(store.send("original", card, "request-1", { prompt: "Different." }, deliver));
  const unknown = await store.send("original", card, "request-2", message, async () => {
    throw new Error("Connection lost after dispatch");
  });
  assert.equal(unknown, "unknown");
  assert.equal(await new CardStore(root).send("original", card, "request-2", message, deliver), "unknown");
  assert.equal(await store.send("original", card, "request-2", message, deliver, 2), "unknown");
  assert.deepEqual(seen, ["Calculate the annual fee."]);
});

test("card IDs that differ only in case have independent versions and state", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "chathtml-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new CardStore(root);
  const first = await store.register("same-agent", { id: "Plan", html: "<div>A</div>" });
  const second = await store.register("same-agent", { id: "plan", html: "<div>B</div>" });
  assert.equal(first.version, 1);
  assert.equal(second.version, 1);
  await store.save("same-agent", first, { modelContent: "A" });
  assert.equal(await store.modelState("same-agent", "plan"), null);
});

test("a confirmed pre-send rejection releases the same draft for a manual retry", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "chathtml-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new CardStore(root);
  const card = await store.register("original", { id: "plan", html: "<div>original</div>" });
  const message = { prompt: "Calculate the annual fee." };
  let checks = 0;
  const reject = async () => { checks++; return "queue_unavailable" as const; };
  const first = await Promise.all([
    store.send("original", card, "request-1", message, reject),
    store.send("original", card, "request-1", message, reject),
  ]);
  assert.deepEqual(first, ["queue_unavailable", "queue_unavailable"]);
  assert.equal(checks, 1);

  const delivered: string[] = [];
  const send = async (prompt: string, messageId: string) => {
    delivered.push(messageId + ": " + prompt);
    return "sent" as const;
  };
  await assert.rejects(
    new CardStore(root).send("original", card, "request-1", { prompt: "Changed draft" }, send),
  );
  const outcomes = await Promise.all([
    store.send("original", card, "request-1", message, send, 2),
    store.send("original", card, "request-1", message, send, 2),
  ]);
  assert.deepEqual(outcomes, ["sent", "sent"]);
  assert.deepEqual(delivered, ["request-1: Calculate the annual fee."]);
});

test("accepted messages can be reviewed after reopening and remain scoped to the sent version", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "chathtml-receipt-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new CardStore(root);
  const first = await store.register("agent", { id: "plan", html: "<div>one</div>" });
  await store.save("agent", first, { modelContent: { seats: 25 }, privateContent: "private tab" });
  const initial = { title: "25 人 · 方案 B", prompt: "按 25 人、方案 B 计算年费。" };
  const later = { prompt: "按 30 人计算年费。" };
  assert.equal((await store.read("agent", first)).receipt, null);
  await store.send("agent", first, "unknown", later, async () => "unknown");
  assert.equal((await store.read("agent", first)).receipt, null);
  await store.send("agent", first, "first", initial, async () => "sent");
  assert.deepEqual((await new CardStore(root).read("agent", first)).receipt, initial);
  await store.send("agent", first, "second", later, async () => "not_accepted");
  assert.deepEqual((await store.read("agent", first)).receipt, initial);
  await store.send("agent", first, "second", later, async () => "sent", 2);
  assert.deepEqual((await store.read("agent", first)).receipt, later);
  const second = await store.register("agent", { id: "plan", html: "<div>two</div>", inheritState: 1 });
  assert.equal((await store.read("agent", second)).receipt, null);
  assert.equal((await store.read("agent", first)).current, false);
  assert.deepEqual((await store.read("agent", first)).receipt, later);
  assert.equal((await store.read("agent", second)).state?.privateContent, "private tab");
});
