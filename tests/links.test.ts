import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { buildDocument, frameTheme } from "../client/document";

function frame() {
  const messages: unknown[] = [];
  const window = Object.assign(new EventTarget(), {
    parent: { postMessage(message: { type: string; payload: unknown }) {
      if (message.type === "external") messages.push(structuredClone(message.payload));
    } },
    ChatHTML: undefined as unknown as { openExternal(link: { href: string }): Promise<boolean> },
  });
  const document = Object.assign(new EventTarget(), {
    documentElement: { dataset: {}, style: { setProperty() {} } },
  });
  const theme = frameTheme({ colors: { surface0: "#ffffff" } } as Parameters<typeof frameTheme>[0]);
  const html = buildDocument("", null, true, true, theme);
  runInNewContext(html.split("<script>")[1].split("</script>")[0], {
    window, document, CustomEvent, URL, setTimeout, clearTimeout,
  });
  function dispatch(type: string, href?: string, trusted = true) {
    const link = href === undefined ? null : { getAttribute: (name: string) => name === "href" ? href : null };
    const event = new Event(type, { cancelable: true });
    Object.defineProperties(event, {
      isTrusted: { value: trusted },
      target: { value: { closest: () => link } },
    });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return { dispatch, messages, api: window.ChatHTML };
}

test("a user clicking inside a web link requests host confirmation without leaving the card", () => {
  const { dispatch, messages } = frame();
  assert.equal(dispatch("click", "https://example.org/docs?a=1#b"), true);
  assert.deepEqual(messages, [{ href: "https://example.org/docs?a=1#b" }]);
  assert.equal(dispatch("click"), false);
  assert.equal(dispatch("submit"), true);
  assert.equal(messages.length, 1);
});

test("only an explicit click can request a web URL from the host", async () => {
  const { dispatch, messages, api } = frame();
  assert.equal(await api.openExternal({ href: "https://example.org" }), false);
  assert.equal(dispatch("click", "https://example.org", false), true);
  for (const href of ["javascript:void(0)", "data:text/html,hi", "file:///test", "/relative", "#details"]) {
    assert.equal(dispatch("click", href), true);
  }
  dispatch("click");
  assert.equal(await api.openExternal({ href: "javascript:void(0)" }), false);
  assert.deepEqual(messages, []);
  dispatch("click");
  void api.openExternal({ href: "http://example.org/page" });
  assert.deepEqual(messages, [{ href: "http://example.org/page" }]);
});
