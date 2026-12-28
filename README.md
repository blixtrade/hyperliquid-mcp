<p align="center">
  <img src="assets/hero.png" alt="Hyperliquid MCP — Zero-Key Perps, Funding & Whale Tracker" width="100%">
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/blixtrade/.github/main/assets/icons/hyperliquid.jpg" alt="hyperliquid" height="26">&nbsp;&nbsp;<img src="https://raw.githubusercontent.com/blixtrade/.github/main/assets/icons/claude.svg" alt="claude" height="26">&nbsp;&nbsp;<img src="https://raw.githubusercontent.com/blixtrade/.github/main/assets/icons/cursor.svg" alt="cursor" height="26">&nbsp;&nbsp;<img src="https://raw.githubusercontent.com/blixtrade/.github/main/assets/icons/nodejs.svg" alt="nodejs" height="26">&nbsp;&nbsp;<img src="https://raw.githubusercontent.com/blixtrade/.github/main/assets/icons/typescript.svg" alt="typescript" height="26">
</p>

<p align="center">
  <a href="https://github.com/blixtrade/hyperliquid-mcp/stargazers"><img src="https://img.shields.io/github/stars/blixtrade/hyperliquid-mcp?style=for-the-badge&logo=github&color=50e3c2&labelColor=0b101b" alt="GitHub stars"></a>
  <a href="https://github.com/blixtrade/hyperliquid-mcp/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/blixtrade/hyperliquid-mcp/test.yml?style=for-the-badge&logo=githubactions&logoColor=white&label=CI&labelColor=0b101b" alt="CI"></a>
  <img src="https://img.shields.io/badge/Dependencies-0-14f195?style=for-the-badge&logo=npm&logoColor=white&labelColor=0b101b" alt="0 Dependencies">
  <img src="https://img.shields.io/badge/MCP-Ready-8b5cf6?style=for-the-badge&logo=anthropic&logoColor=white&labelColor=0b101b" alt="MCP Ready">
  <img src="https://img.shields.io/badge/Markets-235%20Perps-10b981?style=for-the-badge&labelColor=0b101b" alt="235 Markets">
  <img src="https://img.shields.io/badge/Node-%E2%89%A522-5FA04E?style=for-the-badge&logo=node.js&logoColor=white&labelColor=0b101b" alt="Node 22+">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-38bdf8?style=for-the-badge&labelColor=0b101b" alt="MIT"></a>
</p>

<p align="center">
  <b><a href="#-quick-start">⚡ Quick Start</a></b> ·
  <b><a href="#-mcp-server">🤖 MCP Server</a></b> ·
  <b><a href="#-programmatic-api">📦 API</a></b> ·
  <b><a href="https://blixtrade.github.io">🌐 Live Web Scanner</a></b> ·  <b><a href="https://memecoinapi.com/?utm_source=github&utm_medium=readme&utm_campaign=hyperliquid-mcp">🔌 Memecoin API</a></b> ·

  <b><a href="https://github.com/blixtrade">🛠️ All 45+ Tools</a></b>
</p>

<p align="center">
  <img src="assets/demo.svg" alt="hyperliquid-mcp live terminal demo" width="880">
</p>

<p align="center">
  <b>Building a bot, scanner, or AI agent?</b> <a href="https://memecoinapi.com/?utm_source=github&utm_medium=readme&utm_campaign=hyperliquid-mcp"><b>memecoinapi.com</b></a> gives you 88 hosted Solana, pump.fun &amp; multi-chain endpoints + live WebSocket + hosted MCP. &nbsp;<a href="https://memecoinapi.com/keys?utm_source=github&utm_medium=readme&utm_campaign=hyperliquid-mcp"><b>Get an API key &rarr;</b></a>
</p>
---

## 📈 Features

| Command / Tool | What it returns |
|---|---|
| 📊 **`markets`** | All 235+ Hyperliquid perps with mark/oracle price, 24h change, volume, open interest & max leverage |
| 💸 **`funding`** | Annualized funding APR scanner (`--sort abs|high|low`) for carry trades & overcrowded positioning |
| 📖 **`book <COIN>`** | L2 order book mid price, spread in **bps**, 1% bid/ask USD depth & order-book imbalance % |
| 🐋 **`trader <0x...>`** | Live whale equity, margin ratio %, withdrawable USD, open positions, entry/liquidation prices, leverage & uPnL |
| 🧾 **`fills` / `spot`** | Recent trader execution fills with closed PnL & fees, plus Hyperliquid spot token balances |
| 🤖 **`--mcp`** | Native zero-key MCP stdio server exposing **6 read-only tools** to Claude Desktop, Cursor & Windsurf |

---

## ⚡ Quick Start

```bash
# Top perp markets by 24h volume
npx -y github:blixtrade/hyperliquid-mcp markets --limit 15

# Highest annualized funding rates (carry / arb scanner)
npx -y github:blixtrade/hyperliquid-mcp funding --sort abs --limit 15

# L2 order book spread (bps), 1% USD depth & imbalance
npx -y github:blixtrade/hyperliquid-mcp book BTC

# Inspect any Hyperliquid whale wallet
npx -y github:blixtrade/hyperliquid-mcp trader 0x...
npx -y github:blixtrade/hyperliquid-mcp fills 0x... --md
```

Add `--json`, `--csv`, or `--md` to any command.

---

## 🤖 MCP Server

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

Tools (6): `hyperliquid_markets` · `hyperliquid_funding` · `hyperliquid_orderbook` · `hyperliquid_trader` · `hyperliquid_fills` · `hyperliquid_spot`.

---

## 📦 Programmatic API

```js
import { getMarkets, getFundingRates, getOrderBook, getTrader } from "hyperliquid-mcp";

const funding = await getFundingRates({ limit: 10, sort: "abs" });
const book = await getOrderBook("HYPE");
const whale = await getTrader("0x...");
```

## 🔌 Hosted API & Data Feeds

Building a trading bot, dashboard, or AI agent? **[memecoinapi.com](https://memecoinapi.com/?utm_source=github&utm_medium=readme-footer&utm_campaign=hyperliquid-mcp)** provides 88 hosted Solana, pump.fun, and multi-chain endpoints (token metadata, rug/safety checks, holders, bundles, snipers, wallet PnL, trending, live WebSocket & hosted MCP). **[Get an API key →](https://memecoinapi.com/keys?utm_source=github&utm_medium=readme-footer&utm_campaign=hyperliquid-mcp)**

## 🧪 Contributing & License

Run offline tests with `npm test`. Part of **[Blix Trade](https://github.com/blixtrade)** · [SECURITY.md](SECURITY.md) · **MIT Licensed.**
