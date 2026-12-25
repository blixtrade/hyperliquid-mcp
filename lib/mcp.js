// Zero-dependency MCP JSON-RPC 2.0 stdio server for Hyperliquid.
export const MCP_PROTOCOL_VERSION = "2024-11-05";

export function createMcpHandler({ serverInfo, tools }) {
  const map = new Map(tools.map((t) => [t.name, t]));
  return async function handleMessage(msg) {
    if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
      return { jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" } };
    }
    const { id, method, params } = msg;
    if (id === undefined && typeof method === "string" && method.startsWith("notifications/")) return null;
    if (method === "initialize") return { jsonrpc: "2.0", id, result: { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo } };
    if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
    if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) } };
    if (method === "tools/call") {
      const tool = map.get(params?.name);
      if (!tool) return { jsonrpc: "2.0", id, error: { code: -32602, message: `Unknown tool "${params?.name}"` } };
      try {
        const res = await tool.handler(params?.arguments || {});
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: typeof res === "string" ? res : JSON.stringify(res, null, 2) }] } };
      } catch (err) {
        return { jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: `Error: ${err?.message || err}` }] } };
      }
    }
    return { jsonrpc: "2.0", id: id ?? null, error: { code: -32601, message: `Method not found: ${method}` } };
  };
}

export function startMcpServer({ serverInfo, tools, input = process.stdin, output = process.stdout }) {
  const handle = createMcpHandler({ serverInfo, tools });
  let buf = "";
  const send = (o) => { if (o) output.write(JSON.stringify(o) + "\n"); };
  input.setEncoding("utf8");
  input.on("data", (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); continue; }
      handle(msg).then(send).catch((e) => send({ jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32603, message: e?.message || "Internal error" } }));
    }
  });
}
