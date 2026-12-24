import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open, readdir, realpath } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { TextDecoder } from "node:util";
import { z } from "zod";

const manifestName = "manifest.json";
const fileLimit = 8 * 1024 * 1024;
export const skillEntry = "SKILL.md";

export interface SkillInventory {
  name: "chathtml" | "visualize";
  version: string;
  files: readonly string[];
}

export const chathtmlInventory: SkillInventory = { name: "chathtml", version: "1", files: [skillEntry] };

const manifestSchema = z.strictObject({
  version: z.string(),
  files: z.array(z.strictObject({
    path: z.string(),
    bytes: z.number().int().positive().max(fileLimit),
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
  })),
});

async function readFile(path: string, max: number, signal?: AbortSignal): Promise<Buffer> {
  if (await realpath(path) !== path) throw new Error("Skill files must stay inside the package.");
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    const named = await lstat(path);
    if (!stat.isFile() || stat.size > max || stat.dev !== named.dev || stat.ino !== named.ino ||
        await realpath(path) !== path) {
      throw new Error("Invalid Skill file.");
    }
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      if (signal?.aborted) throw new Error("Skill read cancelled.");
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== stat.size) throw new Error("Skill file changed during validation.");
    return buffer.subarray(0, offset);
  } finally {
    await file.close();
  }
}

export async function readPluginIcon(directory: string): Promise<string | undefined> {
  const root = await realpath(directory);
  const file = await readFile(join(root, "assets", "icon.png"), 128 * 1024).catch(() => null);
  return file ? "data:image/png;base64," + file.toString("base64") : undefined;
}

export async function readLocalResource(path: string, max: number): Promise<string> {
  return new TextDecoder("utf-8", { fatal: true }).decode(await readFile(path, max));
}

async function list(root: string, allowed: ReadonlySet<string>, prefixes: ReadonlySet<string>, prefix = ""): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(join(root, prefix), { withFileTypes: true })) {
    const path = prefix + entry.name;
    if (entry.isDirectory() && prefixes.has(path + "/")) {
      found.push(...await list(root, allowed, prefixes, path + "/"));
    } else if (entry.isFile() && allowed.has(path)) {
      found.push(path);
    } else {
      throw new Error("Unexpected Skill resource: " + path);
    }
  }
  return found;
}

export async function loadSkill(packageDirectory: string, inventory: SkillInventory) {
  if (!isAbsolute(packageDirectory)) throw new Error("Expected the absolute plugin installation directory.");
  const plugin = await realpath(packageDirectory);
  const root = join(plugin, "skills", inventory.name);
  try {
    await lstat(root);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  if (await realpath(root) !== root) throw new Error("Skill directory must be inside the plugin package.");

  const decoder = new TextDecoder("utf-8", { fatal: true });
  const manifest = manifestSchema.parse(JSON.parse(decoder.decode(await readFile(join(root, manifestName), 128 * 1024))));
  const entries = new Map(manifest.files.map((entry) => [entry.path, entry]));
  const expected = new Set(inventory.files);
  if (manifest.version !== inventory.version || !expected.has(skillEntry) ||
      entries.size !== expected.size || entries.size !== manifest.files.length ||
      [...expected].some((path) => !entries.has(path))) {
    throw new Error("Skill version or resource inventory is incomplete.");
  }
  const prefixes = new Set<string>();
  for (const path of expected) {
    const parts = path.split("/");
    if (parts.some((part) => !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part))) {
      throw new Error("Invalid Skill resource path.");
    }
    for (let depth = 1; depth < parts.length; depth++) prefixes.add(parts.slice(0, depth).join("/") + "/");
  }
  const files = await list(root, new Set([...expected, manifestName]), prefixes);
  if (files.length !== expected.size + 1) throw new Error("Skill resource is missing.");

  async function verified(path: string, signal?: AbortSignal) {
    const entry = entries.get(path);
    if (!entry) throw new Error("Unknown Skill resource.");
    const data = await readFile(join(root, path), entry.bytes, signal);
    if (data.length !== entry.bytes || createHash("sha256").update(data).digest("hex") !== entry.sha256) {
      throw new Error("Skill resource failed integrity validation.");
    }
    return data;
  }

  for (const path of expected) {
    const data = await verified(path);
    if (path.endsWith(".md")) decoder.decode(data);
  }
  return {
    async resource(path: string, signal?: AbortSignal) {
      return decoder.decode(await verified(path, signal));
    },
    entry: join(root, skillEntry),
    version: manifest.version,
    async read(path = skillEntry, signal?: AbortSignal) {
      if (!path.endsWith(".md") || !entries.has(path)) throw new Error("Choose a listed Skill guide by its relative Markdown path.");
      return decoder.decode(await verified(path, signal));
    },
  };
}
