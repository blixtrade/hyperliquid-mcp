#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { getFills, getFundingRates, getMarkets, getOrderBook, getSpotBalances, getTrader } from "../lib/api.js";
import { startMcpServer } from "../lib/mcp.js";

const HELP = `hyperliquid-mcp: zero-dependency Hyperliquid CLI & MCP server (read-only, zero API keys)

Usage:
  hyperliquid-mcp markets [--limit 20] [--sort volume|oi|change|funding] [--min-oi 0]
  hyperliquid-mcp funding [--limit 20] [--sort abs|high|low] [--min-oi 100000]
  hyperliquid-mcp book <COIN>
  hyperliquid-mcp trader <0xWallet>
  hyperliquid-mcp fills <0xWallet> [--limit 20]
  hyperliquid-mcp spot <0xWallet>
  hyperliquid-mcp --mcp

Options:
  --json          Structured JSON output
  --csv           CSV output (markets, funding, fills, positions)
  --md            Markdown table output
  --mcp           Start MCP stdio server for Claude Desktop, Cursor & Windsurf
  --version, -v   Show version
  --help, -h      Show help
`;

function parseArgs(argv) {
  const out = { _: [] };
  const bools = new Set(["json", "csv", "md", "mcp", "help", "version"]);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h") { out.help = true; continue; }
    if (a === "-v") { out.version = true; continue; }
    if (!a.startsWith("--")) { out._.push(a); continue; }
    const eq = a.indexOf("=");
    if (eq > 2) { out[a.slice(2, eq)] = a.slice(eq + 1); continue; }
    const k = a.slice(2);
    const next = argv[i + 1];
    if (bools.has(k) || next === undefined || next.startsWith("--")) out[k] = true;
    else { out[k] = next; i++; }
  }
  return out;
}

const usd = (n) => {
  n = Number(n);
  if (!Number.isFinite(n)) return "-";
  const a = Math.abs(n);
  const s = n < 0 ? "-" : "";
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(1)}K`;
  return `${s}$${a.toFixed(2)}`;
};
const px = (n) => (Number.isFinite(Number(n)) ? (Number(n) >= 1 ? `$${Number(n).toFixed(2)}` : `$${Number(n).toPrecision(4)}`) : "-");
const pct = (n) => (Number.isFinite(Number(n)) ? `${Number(n) >= 0 ? "+" : ""}${Number(n).toFixed(2)}%` : "-");

function padTable(headers, rows, md = false) {
  if (md) {
    return [
      `| ${headers.join(" | ")} |`,
      `| ${headers.map(() => "---").join(" | ")} |`,
      ...rows.map((r) => `| ${r.join(" | ")} |`),
    ].join("\n");
  }
  const widths = headers.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i] ?? "").length)));
  const fmt = (r) => r.map((v, i) => String(v ?? "").padEnd(widths[i])).join("  ");
  return [fmt(headers), widths.map((w) => "-".repeat(w)).join("  "), ...rows.map(fmt)].join("\n");
}

function toCsv(headers, rows) {
  const esc = (v) => { const s = String(v ?? ""); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [headers.join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
}

export function buildMcpTools(api = { getMarkets, getFundingRates, getOrderBook, getTrader, getFills, getSpotBalances }) {
  return [
    {
      name: "hyperliquid_markets",
      description: "Get live Hyperliquid perpetual futures markets: mark price, 24h change, 24h volume, open interest, and annualized funding rate.",
      inputSchema: {
        type: "object",
        properties: {
          limit: { type: "number", description: "Max markets to return (default 20)." },
          sort: { type: "string", enum: ["volume", "oi", "change", "funding"], description: "Sort order (default volume)." },
          minOi: { type: "number", description: "Minimum open interest in USD." },
        },
      },
      handler: async ({ limit = 20, sort = "volume", minOi = 0 }) => api.getMarkets({ limit, sort, minOi }),
    },
    {
      name: "hyperliquid_funding",
      description: "Find the highest positive or negative annualized perpetual funding rates on Hyperliquid for funding-rate carry or sentiment analysis.",
      inputSchema: {
        type: "object",
        properties: {
          limit: { type: "number", description: "Max rows (default 15)." },
          sort: { type: "string", enum: ["abs", "high", "low"], description: "Sort by absolute magnitude, highest positive, or lowest negative." },
          minOi: { type: "number", description: "Minimum open interest USD (default 100000)." },
        },
      },
      handler: async ({ limit = 15, sort = "abs", minOi = 100000 }) => api.getFundingRates({ limit, sort, minOi }),
    },
    {
      name: "hyperliquid_orderbook",
      description: "Analyze Hyperliquid L2 order book for any coin: best bid/ask, spread in bps, 1% bid/ask USD depth, and order book imbalance.",
      inputSchema: { type: "object", properties: { coin: { type: "string", description: "Ticker e.g. BTC, ETH, SOL, HYPE." } }, required: ["coin"] },
      handler: async ({ coin }) => api.getOrderBook(coin),
    },
    {
      name: "hyperliquid_trader",
      description: "Inspect any Hyperliquid trader/whale wallet: account equity, margin ratio, withdrawable balance, open perp positions, leverage, liquidation prices, and unrealized PnL.",
      inputSchema: { type: "object", properties: { address: { type: "string", description: "0x-prefixed 40-hex wallet address." } }, required: ["address"] },
      handler: async ({ address }) => api.getTrader(address),
    },
    {
      name: "hyperliquid_fills",
      description: "Get a Hyperliquid wallet's recent fills with price, size, notional USD, closed PnL, and fees.",
      inputSchema: {
        type: "object",
        properties: { address: { type: "string" }, limit: { type: "number" } },
        required: ["address"],
      },
      handler: async ({ address, limit = 20 }) => api.getFills(address, { limit }),
    },
    {
      name: "hyperliquid_spot",
      description: "Get spot token balances held by a Hyperliquid wallet.",
      inputSchema: { type: "object", properties: { address: { type: "string" } }, required: ["address"] },
      handler: async ({ address }) => api.getSpotBalances(address),
    },
  ];
}

export async function run(argv, { api = { getMarkets, getFundingRates, getOrderBook, getTrader, getFills, getSpotBalances }, log = console.log, exit = process.exit, mcpStarter = startMcpServer } = {}) {
  const args = parseArgs(argv);
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  if (args.version) { log(pkg.version); return; }
  if (args.mcp || (!args._.length && !args.help && !process.stdin.isTTY && argv.length === 0)) {
    mcpStarter({ serverInfo: { name: "hyperliquid-mcp", version: pkg.version }, tools: buildMcpTools(api) });
    return;
  }
  if (args.help || !args._.length) { log(HELP); exit(args.help ? 0 : 1); return; }

  const cmd = args._[0].toLowerCase();
  const limit = Number(args.limit) || 20;

  if (cmd === "markets" || cmd === "funding") {
    const data = cmd === "funding"
      ? await api.getFundingRates({ limit, sort: args.sort || "abs", minOi: Number(args["min-oi"] ?? 100000) })
      : await api.getMarkets({ limit, sort: args.sort || "volume", minOi: Number(args["min-oi"] ?? 0) });
    if (args.json) { log(JSON.stringify(data, null, 2)); return data; }
    const headers = ["COIN", "MARK", "24H", "VOL 24H", "OPEN INT", "FUNDING APR", "MAX LEV"];
    const rows = data.map((m) => [m.coin, px(m.markPx), pct(m.change24hPct), usd(m.volume24hUsd), usd(m.openInterestUsd), pct(m.fundingAprPct), m.maxLeverage ? `${m.maxLeverage}x` : "-"]);
    log(args.csv ? toCsv(headers, rows) : padTable(headers, rows, Boolean(args.md)));
    return data;
  }

  if (cmd === "book") {
    const data = await api.getOrderBook(args._[1]);
    if (args.json) { log(JSON.stringify(data, null, 2)); return data; }
    log(`${data.coin} L2 Book · Mid ${px(data.mid)} · Spread ${data.spreadBps ?? "-"} bps · 1% Depth Bid ${usd(data.bidDepth1PctUsd)} / Ask ${usd(data.askDepth1PctUsd)} · Imbalance ${pct(data.imbalancePct)}`);
    return data;
  }

  if (cmd === "trader") {
    const data = await api.getTrader(args._[1]);
    if (args.json) { log(JSON.stringify(data, null, 2)); return data; }
    log(`Wallet ${data.address}\nEquity: ${usd(data.accountValueUsd)} · Notional: ${usd(data.totalNotionalUsd)} · Margin Used: ${data.marginRatioPct}% · Unrealized PnL: ${usd(data.totalUnrealizedPnlUsd)}`);
    if (!data.positions.length) { log("No open perp positions."); return data; }
    const headers = ["COIN", "SIDE", "SIZE", "VALUE", "ENTRY", "LIQ", "uPnL", "ROE", "LEV"];
    const rows = data.positions.map((p) => [p.coin, p.side, p.size, usd(p.positionValueUsd), px(p.entryPx), px(p.liquidationPx), usd(p.unrealizedPnlUsd), pct(p.roePct), p.leverage ? `${p.leverage}x` : "-"]);
    log(args.csv ? toCsv(headers, rows) : "\n" + padTable(headers, rows, Boolean(args.md)));
    return data;
  }

  if (cmd === "fills") {
    const data = await api.getFills(args._[1], { limit });
    if (args.json) { log(JSON.stringify(data, null, 2)); return data; }
    const headers = ["TIME", "COIN", "SIDE", "PX", "NOTIONAL", "CLOSED PNL", "FEE"];
    const rows = data.map((f) => [(f.time || "").slice(0, 19).replace("T", " "), f.coin, f.side, px(f.px), usd(f.notionalUsd), usd(f.closedPnlUsd), usd(f.feeUsd)]);
    log(args.csv ? toCsv(headers, rows) : padTable(headers, rows, Boolean(args.md)));
    return data;
  }

  if (cmd === "spot") {
    const data = await api.getSpotBalances(args._[1]);
    if (args.json) { log(JSON.stringify(data, null, 2)); return data; }
    if (!data.length) { log("No spot balances."); return data; }
    const headers = ["COIN", "TOTAL", "IN ORDERS", "ENTRY NTL"];
    const rows = data.map((b) => [b.coin, b.total, b.hold, usd(b.entryNtlUsd)]);
    log(args.csv ? toCsv(headers, rows) : padTable(headers, rows, Boolean(args.md)));
    return data;
  }

  throw new Error(`Unknown command "${cmd}". Run --help for usage.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run(process.argv.slice(2)).catch((e) => { console.error("Error:", e?.message || e); process.exit(1); });
}
