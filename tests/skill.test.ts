import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { defineAgentTool, type AgentToolContext, type PluginServerContext, type PluginSessionOpenRequest } from "@getpaseo/plugin/server";
import { z } from "zod";
import { loadSkill } from "../server/skill";
import { visualizeInventory } from "../server/visualize";
import { sessionGuidance } from "../server/session";
import contribute from "../index.server";

const documents = {
  "SKILL.md": "Fixture entry\n\n[chapter](charts/test.md)\n",
  "charts/test.md": "Fixture chapter\n",
  "assets/test.txt": "Fixture resource\n",
};
const inventory = { name: "visualize" as const, version: "test", files: Object.keys(documents) };

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "chathtml-skill-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, "skills", "visualize");
  const files = [];
  for (const [path, text] of Object.entries(documents)) {
    await mkdir(join(directory, path, ".."), { recursive: true });
    await writeFile(join(directory, path), text);
    files.push({ path, bytes: Buffer.byteLength(text), sha256: createHash("sha256").update(text).digest("hex") });
  }
  const manifest = { version: "test", files };
  await writeFile(join(directory, "manifest.json"), JSON.stringify(manifest));
  return { root, directory, manifest };
}

test("validates the package inventory and serves only verified, relative Markdown files", async (t) => {
  const { root, directory, manifest } = await fixture(t);
  const bundle = await loadSkill(root, inventory);
  assert.ok(bundle);
  assert.equal(await bundle.read(), documents["SKILL.md"]);
  assert.equal(await bundle.read("charts/test.md"), documents["charts/test.md"]);
  for (const path of ["../visualize/SKILL.md", bundle.entry, "charts\\test.md", "assets/test.txt", "unknown.md"]) {
    await assert.rejects(bundle.read(path), /relative Markdown path/);
  }
  await writeFile(join(directory, "charts/test.md"), "Fixture corrupt\n");
  await assert.rejects(bundle.read("charts/test.md"), /integrity validation/);
  await assert.rejects(loadSkill(root, inventory), /integrity validation/);
  await writeFile(join(directory, "charts/test.md"), documents["charts/test.md"]);
  await writeFile(join(directory, "manifest.json"), JSON.stringify({ ...manifest, version: "wrong" }));
  await assert.rejects(loadSkill(root, inventory), /inventory is incomplete/);
  await writeFile(join(directory, "manifest.json"), JSON.stringify({ ...manifest, files: manifest.files.slice(1) }));
  await assert.rejects(loadSkill(root, inventory), /inventory is incomplete/);
});

test("missing, extra and linked resources cannot masquerade as a complete Skill", async (t) => {
  const { root, directory } = await fixture(t);
  const chapter = join(directory, "charts/test.md");
  const isolated = join(root, "outside.md");
  await rename(chapter, isolated);
  await assert.rejects(loadSkill(root, inventory), /resource is missing/);
  await symlink(isolated, chapter);
  await assert.rejects(loadSkill(root, inventory), /Unexpected Skill resource/);
  await rm(chapter);
  await rename(isolated, chapter);
  const extra = join(directory, "extra.md");
  await writeFile(extra, "Unlisted");
  await assert.rejects(loadSkill(root, inventory), /Unexpected Skill resource/);
  await rm(extra);
  await rename(directory, join(root, "relocated"));
  assert.equal(await loadSkill(root, inventory), null);
  await symlink(join(root, "relocated"), directory, "dir");
  await assert.rejects(loadSkill(root, inventory), /inside the plugin package/);
});

const request: PluginSessionOpenRequest = {
  agentId: "agent", workspaceId: "workspace", provider: "test", cwd: "/scratch",
  reason: "create", purpose: "interactive", title: null, background: false, metadata: {}, labels: {},
  tools: [], env: {}, mcpServers: {},
  capabilities: { appendSystemPrompt: true, tools: true, disabledTools: [], mcpServers: true },
};
const register = defineAgentTool({
  name: "chathtml_register", description: "Register an HTML fragment.", input: z.object({}),
  execute: () => ({ text: "registered" }),
});

const context = { signal: new AbortController().signal } as AgentToolContext;

test("session instructions point to the on-demand ChatHTML skill and its example renders", async () => {
  const { transformReply } = await import("../client/references");
  const { nativeReply } = await import("../client/native/model");
  const { parseBlock, renderBlock } = await import("../client/native/jsx");
  const session = await sessionGuidance(request, register, process.cwd());
  assert.match(session.guidance ?? "", /chathtml_read_skill/);
  assert.ok(session.guidance && session.guidance.length < 200);
  const tool = session.tools.find((entry) => entry.name === "chathtml_read_skill");
  assert.ok(tool);
  const guide = (await tool.execute({}, context)).text;
  assert.ok(guide);
  const item = transformReply(guide, "complete")?.items[0];
  const region = nativeReply.parse(item?.data).parts.find((p) => p.kind === "jsx");
  assert.ok(region?.kind === "jsx");
  const program = parseBlock(region.data.source, false);
  const result = renderBlock(program, 0, {});
  assert.ok(result?.type === "layout");
  const field = result.children[0];
  assert.ok(field.type === "slider");
  const adjusted = renderBlock(program, 0, { [field.id]: 6 });
  assert.ok(adjusted?.type === "layout");
  const price = adjusted.children[1];
  assert.ok(price.type === "metric" && price.value === 72);
});

test("the read tool loads Visualize separately and restricts chapter paths", async () => {
  const session = await sessionGuidance(request, register, process.cwd());
  const tool = session.tools.find((entry) => entry.name === "chathtml_read_skill");
  assert.ok(tool);
  const html = await loadSkill(process.cwd(), visualizeInventory);
  assert.ok(html);
  assert.equal((await tool.execute({ skill: "visualize" }, context)).text, await html.read());
  assert.equal((await tool.execute({ path: "charts/line.md" }, context)).text, await html.read("charts/line.md"));
  for (const path of ["../chathtml/SKILL.md", "/secret.md", "assets/visualize.js"]) {
    await assert.rejects(Promise.resolve(tool.execute({ path }, context)), /relative Markdown path/);
  }
});

test("skill discovery respects host capabilities and the local path opt-in", async () => {
  const local = { ...request, labels: { "chathtml/local-skill-readable": "true" } };
  const toolsOnly = { ...local, capabilities: { ...local.capabilities, appendSystemPrompt: false } };
  const tools = await sessionGuidance(toolsOnly, register, process.cwd());
  assert.equal(tools.guidance, undefined);
  assert.ok(tools.tools.some((entry) => entry.name === "chathtml_read_skill"));
  const promptOnly = { ...local, capabilities: { ...local.capabilities, tools: false } };
  const prompt = await sessionGuidance(promptOnly, undefined, process.cwd());
  assert.ok(prompt.guidance?.includes(join(process.cwd(), "skills/chathtml/SKILL.md")));
  assert.deepEqual(prompt.tools, []);
  assert.equal((await sessionGuidance({ ...promptOnly, labels: {} }, undefined, process.cwd())).guidance, undefined);
  const disabled = { ...request, capabilities: { ...request.capabilities, disabledTools: ["chathtml_read_skill"] } };
  const restricted = await sessionGuidance(disabled, register, process.cwd());
  assert.deepEqual(restricted.tools.map(({ name }) => name), ["chathtml_register"]);
  assert.equal(restricted.guidance, undefined);
  const missing = await sessionGuidance(local, register, null);
  assert.deepEqual(missing.tools.map(({ name }) => name), ["chathtml_register"]);
  assert.equal(missing.guidance, undefined);
});

test("registration keeps field limits off the wire and enforces them before saving", async (t) => {
  const home = await mkdtemp(join(tmpdir(), "chathtml-tools-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const previous = process.env.PASEO_HOME;
  const paseo = { agents: {
    subscribe: () => () => {},
    list: async () => ({ subscription: { release: async () => {} } }),
  } };
  let open!: (input: { request: PluginSessionOpenRequest }, ctx: { paseo: typeof paseo }) => Promise<PluginSessionOpenRequest>;
  process.env.PASEO_HOME = home;
  try {
    const dispose = contribute({
      handle() {},
      addHook(_event: string, callback: typeof open) { open = callback; return () => {}; },
    } as unknown as PluginServerContext);
    t.after(dispose);
  } finally {
    if (previous === undefined) delete process.env.PASEO_HOME;
    else process.env.PASEO_HOME = previous;
  }
  const capabilities = { ...request.capabilities, disabledTools: ["chathtml_read_skill", "chathtml_get_state"] };
  const { tools } = await open({ request: { ...request, capabilities } }, { paseo });
  assert.deepEqual(tools.map(({ name }) => name), ["chathtml_register"]);
  const [tool] = tools;
  assert.ok(JSON.stringify(z.toJSONSchema(tool.input, { io: "input" })).length < 365);
  const ctx = { ...context, agent: { id: request.agentId } } as AgentToolContext;
  const call = (fields: object) => tool.execute(tool.input.parse({ html: '<div id="a">OK</div>', ...fields }), ctx);
  for (const fields of [{ id: "../bad" }, { title: " " }, { inheritState: 0 }, { path: "also.html" }]) {
    assert.equal((await call(fields)).isError, true);
  }
  const result = await call({ id: "sample", title: "Sample" });
  assert.match(result.text!, /^::chathtml/);
  assert.equal(JSON.parse(result.text!.slice("::chathtml".length)).version, 1);
});
