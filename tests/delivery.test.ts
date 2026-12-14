import assert from "node:assert/strict";
import { test } from "node:test";
import { createHostClient } from "@getpaseo/client/node";
import { queueUnavailableBeforeSend } from "../server/delivery";

test("recognizes the SDK queue guard before transport and treats identical remote text as unknown", async () => {
  const client = createHostClient("127.0.0.1:1", { clientId: "chathtml-sdk-contract-test", clientType: "cli" });
  try {
    await assert.rejects(client.sendAgentMessage("agent", "draft", { activeTurnBehavior: "queue" }), (error) => {
      assert.ok(error instanceof Error);
      assert.equal(queueUnavailableBeforeSend(error), true);
      assert.equal(queueUnavailableBeforeSend(new Error(error.message)), false);
      return true;
    });
  } finally {
    await client.close();
  }
});
