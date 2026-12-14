import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { defineAgentTool, type AgentToolContext, type PluginSessionOpenRequest } from "@getpaseo/plugin/server";
import { z } from "zod";
import { loadSkill } from "../server/skill";
import { sessionGuidance } from "../server/session";

const documents = {
  "SKILL.md": "Fixture entry\n\n[chapter](charts/test.md)\n",
  "charts/test.md": "Fixture chapter\n",
  "assets/test.txt": "Fixture resource\n",
};
const inventory = { version: "test", files: Object.keys(documents) };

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
  await assert.rejects(loadSkill(root, inventory), /Unexpected Visualize resource/);
  await rm(chapter);
  await rename(isolated, chapter);
  const extra = join(directory, "extra.md");
  await writeFile(extra, "Unlisted");
  await assert.rejects(loadSkill(root, inventory), /Unexpected Visualize resource/);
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

test("the open hook chooses guide delivery from effective capabilities and package presence", async (t) => {
  const { root } = await fixture(t);
  const skill = await loadSkill(root, inventory);
  assert.ok(skill);

  const remote = sessionGuidance(request, register, skill);
  assert.match(remote.guidance ?? "", /dragging a seat count/);
  assert.match(remote.guidance ?? "", /Leave existing Artideck work, formal deliverables, share links and reviews to Artideck/);
  assert.match(remote.guidance ?? "", /chathtml_read_skill/);
  assert.ok(!remote.guidance?.includes(skill.entry));
  const tool = remote.tools.find((entry) => entry.name === "chathtml_read_skill");
  assert.ok(tool);
  const context = { signal: new AbortController().signal } as AgentToolContext;
  assert.equal((await tool.execute({}, context)).text, documents["SKILL.md"]);
  assert.equal((await tool.execute({ path: "charts/test.md" }, context)).text, documents["charts/test.md"]);
  await assert.rejects(Promise.resolve(tool.execute({ path: "/secret.md" }, context)), /relative Markdown path/);

  const local = { ...request, labels: { "chathtml/local-skill-readable": "true" } };
  assert.ok(sessionGuidance(local, register, skill).guidance?.includes(skill.entry));
  const toolsOnly = { ...local, capabilities: { ...local.capabilities, appendSystemPrompt: false } };
  const tools = sessionGuidance(toolsOnly, register, skill);
  assert.equal(tools.guidance, undefined);
  assert.ok(tools.tools.find((entry) => entry.name === "chathtml_read_skill")?.description.includes("dragging a seat count"));
  const promptOnly = { ...local, capabilities: { ...local.capabilities, tools: false } };
  const prompt = sessionGuidance(promptOnly, undefined, skill);
  assert.ok(prompt.guidance?.includes(skill.entry));
  assert.match(prompt.guidance ?? "", /Registration is unavailable/);
  assert.deepEqual(prompt.tools, []);
  assert.equal(sessionGuidance({ ...promptOnly, labels: {} }, undefined, skill).guidance, undefined);
  const disabled = { ...local, capabilities: { ...local.capabilities, disabledTools: ["chathtml_read_skill"] } };
  assert.deepEqual(sessionGuidance(disabled, register, skill).tools.map(({ name }) => name), ["chathtml_register"]);
  assert.ok(!sessionGuidance(disabled, register, skill).guidance?.includes("chathtml_read_skill"));
  const neither = { ...promptOnly, capabilities: { ...promptOnly.capabilities, appendSystemPrompt: false } };
  assert.deepEqual(sessionGuidance(neither, undefined, skill), { tools: [], guidance: undefined });

  const missing = sessionGuidance(local, register, null);
  assert.deepEqual(missing.tools.map(({ name }) => name), ["chathtml_register"]);
  assert.ok(!missing.guidance?.includes(skill.entry));
  assert.ok(!missing.guidance?.includes("chathtml_read_skill"));
});
