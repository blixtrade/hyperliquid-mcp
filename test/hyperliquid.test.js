import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isEvmAddress, parseMarkets, parseOrderBook, parseTraderState } from "../lib/api.js";
import { createMcpHandler, MCP_PROTOCOL_VERSION } from "../lib/mcp.js";
import { buildMcpTools, run } from "../bin/hyperliquid-mcp.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bin = join(root, "bin/hyperliquid-mcp.js");

const SAMPLE_META = [
  { universe: [{ name: "BTC", maxLeverage: 50 }, { name: "HYPE", maxLeverage: 10 }] },
  [
    { markPx: "100000", prevDayPx: "95000", oraclePx: "99950", funding: "0.00005", openInterest: "1000", dayNtlVlm: "500000000" },
    { markPx: "25", prevDayPx: "20", oraclePx: "24.9", funding: "-0.0002", openInterest: "200000", dayNtlVlm: "80000000" },
  ],
];

test("parseMarkets calculates OI USD, 24h change, and annualized funding APR", () => {
  const rows = parseMarkets(SAMPLE_META);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].coin, "BTC");
  assert.equal(rows[0].openInterestUsd, 100000000);
  assert.equal(rows[0].fundingAprPct, 43.8);
  assert.equal(rows[1].change24hPct, 25);
  assert.equal(rows[1].fundingAprPct, -175.2);
});

test("parseOrderBook computes spread bps, 1% depth, and order-book imbalance", () => {
  const book = parseOrderBook({
    coin: "BTC",
    levels: [
      [{ px: "100000", sz: "2", n: 3 }, { px: "99500", sz: "3", n: 2 }, { px: "90000", sz: "10", n: 1 }],
      [{ px: "100020", sz: "1", n: 2 }, { px: "100500", sz: "1", n: 1 }],
    ],
  }, "BTC");
  assert.equal(book.mid, 100010);
  assert.equal(book.spreadBps, 2);
  assert.ok(book.bidDepth1PctUsd > book.askDepth1PctUsd);
  assert.ok(book.imbalancePct > 0);
});

test("parseTraderState extracts equity, margin ratio, and sorted open positions", () => {
  const st = parseTraderState({
    marginSummary: { accountValue: "100000", totalNtlPos: "250000", totalMarginUsed: "25000" },
    withdrawable: "75000",
    assetPositions: [
      { position: { coin: "ETH", szi: "-10", entryPx: "3000", positionValue: "30000", unrealizedPnl: "1200", returnOnEquity: "0.2", leverage: { value: 5, type: "cross" }, liquidationPx: "3600" } },
      { position: { coin: "BTC", szi: "2", entryPx: "98000", positionValue: "200000", unrealizedPnl: "4000", returnOnEquity: "0.1", leverage: { value: 10, type: "cross" }, liquidationPx: "85000" } },
    ],
  }, "0x0000000000000000000000000000000000001234");
  assert.equal(st.marginRatioPct, 25);
  assert.equal(st.totalUnrealizedPnlUsd, 5200);
  assert.equal(st.positions[0].coin, "BTC");
  assert.equal(st.positions[1].side, "SHORT");
});

test("CLI --version, --help, tables, CSV, Markdown, and MCP work offline", async () => {
  assert.match(execFileSync(process.execPath, [bin, "--version"], { encoding: "utf8" }).trim(), /^\d+\.\d+\.\d+$/);
  assert.ok(execFileSync(process.execPath, [bin, "--help"], { encoding: "utf8" }).includes("hyperliquid-mcp"));
  assert.equal(isEvmAddress("0x0000000000000000000000000000000000001234"), true);
  assert.equal(isEvmAddress("nope"), false);

  const fakeApi = {
    getMarkets: async () => parseMarkets(SAMPLE_META),
    getFundingRates: async () => parseMarkets(SAMPLE_META),
    getOrderBook: async (coin) => ({ coin, bestBid: 100, bestAsk: 100.1, mid: 100.05, spreadBps: 10, bidDepth1PctUsd: 50000, askDepth1PctUsd: 40000, imbalancePct: 11.1 }),
    getTrader: async (addr) => ({ address: addr, accountValueUsd: 1000, totalNotionalUsd: 0, totalMarginUsedUsd: 0, marginRatioPct: 0, totalUnrealizedPnlUsd: 0, positions: [] }),
    getFills: async () => [],
    getSpotBalances: async () => [],
  };

  const out = [];
  await run(["funding", "--md"], { api: fakeApi, log: (s) => out.push(s) });
  assert.ok(out.join("\n").includes("| COIN | MARK |"));

  const mcp = createMcpHandler({ serverInfo: { name: "hyperliquid-mcp", version: "1.0.0" }, tools: buildMcpTools(fakeApi) });
  const init = await mcp({ jsonrpc: "2.0", id: 1, method: "initialize" });
  assert.equal(init.result.protocolVersion, MCP_PROTOCOL_VERSION);
  const tools = await mcp({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.equal(tools.result.tools.length, 6);
  const call = await mcp({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "hyperliquid_orderbook", arguments: { coin: "BTC" } } });
  assert.equal(JSON.parse(call.result.content[0].text).spreadBps, 10);
});
