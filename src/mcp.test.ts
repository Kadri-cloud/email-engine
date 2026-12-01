// The MCP server's safety labels, read the way a client reads them: over stdio.
// Listing tools needs no engine, so ENGINE_URL points nowhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("every MCP tool carries the agreed safety annotations, and the version matches package.json", async () => {
  const client = new Client({ name: "mcp-test", version: "0.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("./mcp.js", import.meta.url))],
      env: { ...process.env, ENGINE_URL: "http://127.0.0.1:9", ENGINE_MCP_TOKEN: "dummy" },
    }),
  );
  try {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 19);
    const where = (k: "readOnlyHint" | "destructiveHint") => tools.filter((t) => t.annotations?.[k] === true).map((t) => t.name).sort();
    assert.deepEqual(where("readOnlyHint"), ["get_action", "get_attachment", "get_message", "get_thread", "list_accounts_and_folders", "list_events", "list_tags", "search_mail"]);
    assert.deepEqual(where("destructiveHint"), ["approve_action", "delete_message", "send_mail"]);
    for (const t of tools) assert.equal(typeof t.annotations?.readOnlyHint, "boolean", `${t.name} has no readOnlyHint`);
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    assert.equal(client.getServerVersion()?.version, pkg.version);
  } finally {
    await client.close();
  }
});
