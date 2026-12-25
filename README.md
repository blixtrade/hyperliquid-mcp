# Hyperliquid CLI & MCP Server (`hyperliquid-mcp`)

Zero-dependency, **zero-API-key** read-only **Hyperliquid** CLI, Node.js library, and **native MCP server** for Claude Desktop, Cursor, Windsurf, and Claude Code. Inspect all 230+ perpetual markets, annualized funding rates, L2 order book depth/imbalance, whale positions, liquidation prices, fills, and spot balances directly from `api.hyperliquid.xyz/info`.

[![GitHub stars](https://img.shields.io/github/stars/blixtrade/hyperliquid-mcp?style=flat&color=14f195)](https://github.com/blixtrade/hyperliquid-mcp/stargazers) ![Node 22+](https://img.shields.io/badge/node-%E2%89%A522-5FA04E?logo=node.js&logoColor=white) ![Dependencies: 0](https://img.shields.io/badge/dependencies-0-2ea44f) ![MCP Ready](https://img.shields.io/badge/MCP-ready-7c3aed) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![CI](https://github.com/blixtrade/hyperliquid-mcp/actions/workflows/test.yml/badge.svg)](https://github.com/blixtrade/hyperliquid-mcp/actions/workflows/test.yml)

## Quick start (CLI)

Requires **Node.js 22+**. Zero dependencies, zero API keys, read-only (no private keys).

```bash
# Top perp markets by 24h volume
npx -y github:blixtrade/hyperliquid-mcp markets --limit 15

# Highest annualized funding rates (carry / sentiment scanner)
npx -y github:blixtrade/hyperliquid-mcp funding --sort abs --limit 15

# L2 order book spread (bps), 1% bid/ask USD depth & imbalance
npx -y github:blixtrade/hyperliquid-mcp book BTC

# Inspect any whale/trader wallet: equity, margin ratio, positions, liq prices & uPnL
npx -y github:blixtrade/hyperliquid-mcp trader 0x...
npx -y github:blixtrade/hyperliquid-mcp fills 0x... --limit 20
npx -y github:blixtrade/hyperliquid-mcp spot 0x...
```

Add `--json`, `--csv`, or `--md` to any command for pipelines, bots, or Discord/GitHub reports.

## Use as an MCP Server (Claude Desktop / Cursor / Claude Code)

```json
{
  "mcpServers": {
    "hyperliquid": {
      "command": "npx",
      "args": ["-y", "github:blixtrade/hyperliquid-mcp", "--mcp"]
    }
  }
}
```

Exposed tools (6): `hyperliquid_markets`, `hyperliquid_funding`, `hyperliquid_orderbook`, `hyperliquid_trader`, `hyperliquid_fills`, `hyperliquid_spot`.

## Programmatic API (ESM + TypeScript)

```js
import { getMarkets, getFundingRates, getOrderBook, getTrader } from "hyperliquid-mcp";

const funding = await getFundingRates({ limit: 10, sort: "abs" });
const book = await getOrderBook("HYPE");
const whale = await getTrader("0x...");
```

## Contributing & License

Offline tests run with `npm test`. Part of the free open-source **[Blix Trade](https://github.com/blixtrade)** multi-chain toolkit. MIT Licensed.
