import { createHash, randomBytes, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, readdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { extname, isAbsolute, join, posix, relative, sep, win32 } from "node:path";
import { TextDecoder } from "node:util";
import { z } from "zod";
import { cardId, followUp, htmlLimit, reference, state, stateInput, stateLimit, type ConfirmedMessage, type DeliveryStatus, type Reference } from "../shared/cards";

export const registration = reference.pick({ id: true, title: true, mode: true }).partial().extend({
  path: z.string().min(1).max(1024).optional(),
  html: z.string().min(1).max(htmlLimit).optional(),
  inheritState: reference.shape.version.optional(),
}).refine(({ path, html }) => (path === undefined) !== (html === undefined), {
  message: "Provide exactly one of path or html.",
});

function absent(error: unknown): boolean {
  return (error as NodeJS.ErrnoException)?.code === "ENOENT";
}

async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (absent(error)) return null;
    throw error;
  }
}

async function writeJson(path: string, value: unknown) {
  const temporary = path + "." + randomUUID() + ".tmp";
  try {
    await writeFile(temporary, JSON.stringify(value), { mode: 0o600, flag: "wx" });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

function hash(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

export class CardStore {
  private readonly pending = new Map<string, Promise<unknown>>();

  constructor(private readonly root: string) {}

  sourceDirectory(agentId: string) {
    return join(this.root, "sources", hash(agentId));
  }

  private sessionDirectory(agentId: string) {
    return join(this.root, "sessions", hash(agentId));
  }

  private cardDirectory(agentId: string, id: string) {
    return join(this.sessionDirectory(agentId), hash(cardId.parse(id)));
  }

  private async serial<T>(agentId: string, run: () => Promise<T>): Promise<T> {
    const task = (this.pending.get(agentId) ?? Promise.resolve()).catch(() => {}).then(run);
    this.pending.set(agentId, task);
    try {
      return await task;
    } finally {
      if (this.pending.get(agentId) === task) this.pending.delete(agentId);
    }
  }

  private async readSource(agentId: string, path: string) {
    const segments = path.split(/[\\/]/);
    if (isAbsolute(path) || win32.parse(path).root || segments.some((part) => !part || part === "." || part === "..") ||
        ![".html", ".htm"].includes(extname(path).toLowerCase())) {
      throw new Error("Use a relative HTML path inside the session source directory.");
    }
    const source = this.sourceDirectory(agentId);
    const base = await realpath(source);
    if ((await lstat(source)).isSymbolicLink()) throw new Error("Invalid session source directory.");
    let target = base;
    for (const segment of segments) {
      target = join(target, segment);
      if ((await lstat(target)).isSymbolicLink()) throw new Error("Symbolic links are not accepted.");
    }
    const local = relative(base, await realpath(target));
    if (!local || local.startsWith(".." + sep) || local === ".." || isAbsolute(local)) {
      throw new Error("HTML file is outside the session source directory.");
    }
    const file = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const info = await file.stat();
      const named = await lstat(target);
      if (!info.isFile() || named.dev !== info.dev || named.ino !== info.ino ||
          await realpath(target) !== target || info.size >= htmlLimit) {
        throw new Error("Expected a regular HTML file smaller than 1 MB.");
      }
      const bytes = Buffer.alloc(htmlLimit);
      const { bytesRead } = await file.read({ buffer: bytes, length: bytes.length, position: 0 });
      const after = await file.stat();
      if (bytesRead !== info.size || after.size !== info.size || after.mtimeMs !== info.mtimeMs) {
        throw new Error("The HTML file changed while being read.");
      }
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, bytesRead));
    } finally {
      await file.close();
    }
  }

  private async versions(directory: string) {
    const files = await readdir(directory).catch((error) => {
      if (absent(error)) return [];
      throw error;
    });
    return files.flatMap((name) => {
      const match = /^([1-9]\d*)\.snapshot\.json$/.exec(name);
      return match ? [Number(match[1])] : [];
    }).sort((left, right) => right - left);
  }

  native(agentId: string, messageId: string): Promise<Reference> {
    const id = "native-" + hash(messageId);
    return this.serial(agentId, async () => {
      const directory = this.cardDirectory(agentId, id);
      const snapshot = await readJson(join(directory, "1.snapshot.json"));
      if (snapshot) {
        const { key } = z.object({ native: z.literal(true), key: z.string() }).parse(snapshot);
        return reference.parse({ id, version: 1, key });
      }
      const key = randomBytes(32).toString("hex");
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeJson(join(directory, "1.snapshot.json"), { native: true, key, html: "", initialState: null });
      return { id, version: 1, key };
    });
  }

  async register(agentId: string, input: z.input<typeof registration>): Promise<Reference> {
    const { path, html, id, title, mode, inheritState } = registration.parse(input);
    return this.serial(agentId, async () => {
      const content = path !== undefined ? await this.readSource(agentId, path) : html!;
      if (!content.trim() || Buffer.byteLength(content, "utf8") >= htmlLimit) {
        throw new Error("Expected a non-empty HTML fragment smaller than 1 MB.");
      }
      const resolvedId = id ?? (path ? hash(posix.normalize(path.replaceAll("\\", "/"))).slice(0, 24) : randomUUID());
      if (/^native-[a-f0-9]{64}$/.test(resolvedId)) throw new Error("Reserved native card ID.");
      const directory = this.cardDirectory(agentId, resolvedId);
      const [latest = 0] = await this.versions(directory);
      const version = latest + 1;
      if (inheritState !== undefined && inheritState !== latest) {
        throw new Error("State can only be inherited from the preceding version.");
      }
      const initialState = inheritState === undefined ? null : await this.readState(directory, inheritState);
      const key = randomBytes(32).toString("hex");
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeJson(join(directory, version + ".snapshot.json"), { key, html: content, initialState });
      return reference.parse({ id: resolvedId, version, key, title, mode });
    });
  }

  private async snapshot(directory: string, version: number) {
    return await readJson(join(directory, version + ".snapshot.json")) as {
      key: string;
      html: string;
      initialState: StateOrNull;
    } | null;
  }

  private async readState(directory: string, version: number): Promise<StateOrNull> {
    const saved = await readJson(join(directory, version + ".state.json"));
    return saved === null ? (await this.snapshot(directory, version))?.initialState ?? null : state.parse(saved);
  }

  private async authorize(agentId: string, input: Reference) {
    const card = reference.parse(input);
    const directory = this.cardDirectory(agentId, card.id);
    const snapshot = await this.snapshot(directory, card.version);
    if (!snapshot || snapshot.key !== card.key) throw new Error("Card unavailable in this conversation.");
    const [latest] = await this.versions(directory);
    return { directory, snapshot, current: latest === card.version };
  }

  private async latestReceipt(directory: string, version: number) {
    const files = await readdir(directory);
    let latest: { sequence: number; message: ConfirmedMessage } | null = null;
    for (const file of files) {
      if (!file.startsWith(version + ".") || !file.endsWith(".delivery.json")) continue;
      const record = await readJson(join(directory, file)) as {
        status?: string; sequence?: number; message?: unknown;
      } | null;
      if (record?.status !== "sent" || typeof record.sequence !== "number" ||
          (latest && record.sequence <= latest.sequence)) continue;
      const message = followUp.safeParse(record.message);
      if (message.success) latest = { sequence: record.sequence, message: message.data };
    }
    return latest;
  }

  read(agentId: string, card: Reference) {
    return this.serial(agentId, async () => {
      const { directory, snapshot, current } = await this.authorize(agentId, card);
      return {
        html: snapshot.html,
        state: await this.readState(directory, card.version),
        receipt: (await this.latestReceipt(directory, card.version))?.message ?? null,
        current,
      };
    });
  }

  async save(agentId: string, card: Reference, input: z.input<typeof stateInput>) {
    const { modelContent = null, privateContent = null } = stateInput.parse(input);
    const next = { modelContent, privateContent };
    const json = JSON.stringify(next);
    if (Buffer.byteLength(json, "utf8") > stateLimit || /data:image\/|"(?:attachments|images|mimeType)"\s*:/i.test(json)) {
      throw new Error("Widget state accepts up to 16 KiB of JSON without image attachments.");
    }
    return this.serial(agentId, async () => {
      const { directory, current } = await this.authorize(agentId, card);
      if (!current) throw new Error("This card version is read-only.");
      await writeJson(join(directory, card.version + ".state.json"), next);
    });
  }

  modelState(agentId: string, id: string) {
    return this.serial(agentId, async () => {
      const directory = this.cardDirectory(agentId, id);
      for (const version of await this.versions(directory)) {
        const saved = await this.readState(directory, version);
        if (saved) return { version, modelContent: saved.modelContent };
      }
      return null;
    });
  }

  send(agentId: string, card: Reference, requestId: string, input: z.infer<typeof followUp>,
    deliver: (prompt: string, messageId: string) => Promise<DeliveryStatus>, attempt = 1): Promise<DeliveryStatus> {
    const message = followUp.parse(input);
    const { prompt } = message;
    return this.serial(agentId, async () => {
      const { directory, current } = await this.authorize(agentId, card);
      const receipt = join(directory, card.version + "." + hash(requestId) + ".delivery.json");
      const previous = await readJson(receipt) as {
        status: "sent" | "pending" | "rejected";
        digest: string;
        attempt?: number;
        outcome?: DeliveryStatus;
      } | null;
      const digest = hash(prompt);
      if (previous && previous.digest !== digest) throw new Error("This request ID belongs to a different draft.");
      if (previous?.status === "sent") return "sent";
      if (previous?.status === "pending") return "unknown";
      if (!current) return "unavailable";
      const lastAttempt = previous?.attempt ?? 0;
      if (previous?.status === "rejected" && attempt <= lastAttempt) {
        return previous.outcome ?? "unknown";
      }
      if (attempt !== lastAttempt + 1) return "unknown";

      const previousReceipt = await this.latestReceipt(directory, card.version);
      await writeJson(receipt, { status: "pending", digest, attempt });
      let status: DeliveryStatus;
      try {
        status = await deliver(prompt, requestId);
      } catch {
        return "unknown";
      }
      if (status !== "unknown") {
        await writeJson(receipt, {
          status: status === "sent" ? "sent" : "rejected", digest, attempt, outcome: status,
          ...(status === "sent" && { sequence: (previousReceipt?.sequence ?? 0) + 1, message }),
        });
      }
      return status;
    });
  }

  remove(agentId: string) {
    return this.serial(agentId, async () => {
      await rm(this.sessionDirectory(agentId), { recursive: true, force: true });
      await rm(this.sourceDirectory(agentId), { recursive: true, force: true });
    });
  }
}

type StateOrNull = z.infer<typeof state> | null;
