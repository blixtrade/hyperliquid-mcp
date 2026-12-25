// Read-only Hyperliquid Info API client + pure analytics (markets, funding APR, L2 depth, trader PnL).
// Zero runtime dependencies. Requires Node.js 22+.

export const DEFAULT_API = "https://api.hyperliquid.xyz/info";

export function isEvmAddress(s) {
  return typeof s === "string" && /^0x[0-9a-fA-F]{40}$/.test(s);
}

/** POST one read-only request to Hyperliquid /info with timeout and retry. */
export async function info(body, { apiUrl = process.env.HYPERLIQUID_API_URL || DEFAULT_API, timeout = 12000, retries = 2, fetchImpl = globalThis.fetch } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(apiUrl, {
        method: "POST",
        headers: { "content-type": "application/json", "user-agent": "blixtrade-hyperliquid-mcp" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeout),
      });
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`Hyperliquid HTTP ${res.status}`);
        if (attempt === retries) throw lastErr;
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
        continue;
      }
      if (!res.ok) throw Object.assign(new Error(`Hyperliquid HTTP ${res.status}`), { fatal: true });
      return await res.json();
    } catch (err) {
      if (err.fatal || attempt === retries) throw err;
      lastErr = err;
      await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
    }
  }
  throw lastErr;
}

/** Pure transform: combine meta.universe + assetCtxs into rich perp market snapshots. */
export function parseMarkets(raw) {
  if (!Array.isArray(raw) || raw.length < 2) throw new Error("Unexpected metaAndAssetCtxs response.");
  const universe = raw[0]?.universe || [];
  const ctxs = raw[1] || [];
  const out = [];
  for (let i = 0; i < Math.min(universe.length, ctxs.length); i++) {
    const u = universe[i] || {};
    const c = ctxs[i] || {};
    const markPx = Number(c.markPx);
    const prevDayPx = Number(c.prevDayPx);
    const oraclePx = Number(c.oraclePx);
    const fundingHr = Number(c.funding);
    const oiTokens = Number(c.openInterest);
    const vol24h = Number(c.dayNtlVlm);
    const oiUsd = Number.isFinite(oiTokens) && Number.isFinite(markPx) ? oiTokens * markPx : 0;
    const change24hPct = Number.isFinite(prevDayPx) && prevDayPx > 0 && Number.isFinite(markPx)
      ? ((markPx - prevDayPx) / prevDayPx) * 100
      : null;
    const fundingAprPct = Number.isFinite(fundingHr) ? fundingHr * 24 * 365 * 100 : null;
    const premiumPct = Number.isFinite(markPx) && Number.isFinite(oraclePx) && oraclePx > 0
      ? ((markPx - oraclePx) / oraclePx) * 100
      : null;

    out.push({
      coin: u.name,
      maxLeverage: u.maxLeverage ?? null,
      markPx: Number.isFinite(markPx) ? markPx : null,
      oraclePx: Number.isFinite(oraclePx) ? oraclePx : null,
      change24hPct: change24hPct != null ? Number(change24hPct.toFixed(2)) : null,
      volume24hUsd: Number.isFinite(vol24h) ? Math.round(vol24h) : 0,
      openInterestUsd: Math.round(oiUsd),
      funding1hPct: Number.isFinite(fundingHr) ? Number((fundingHr * 100).toFixed(5)) : null,
      fundingAprPct: fundingAprPct != null ? Number(fundingAprPct.toFixed(2)) : null,
      premiumPct: premiumPct != null ? Number(premiumPct.toFixed(4)) : null,
    });
  }
  return out;
}

/** Pure transform: analyze L2 book into spread (bps), 1% bid/ask depth, and order-book imbalance. */
export function parseOrderBook(raw, coin) {
  const levels = raw?.levels || [[], []];
  const bids = (levels[0] || []).map((l) => ({ px: Number(l.px), sz: Number(l.sz), n: Number(l.n || 0) }));
  const asks = (levels[1] || []).map((l) => ({ px: Number(l.px), sz: Number(l.sz), n: Number(l.n || 0) }));
  const bestBid = bids[0]?.px ?? null;
  const bestAsk = asks[0]?.px ?? null;
  const mid = bestBid != null && bestAsk != null ? (bestBid + bestAsk) / 2 : null;
  const spreadBps = mid && bestBid != null && bestAsk != null ? Number((((bestAsk - bestBid) / mid) * 10000).toFixed(2)) : null;

  const bidDepth1Pct = mid ? bids.filter((b) => b.px >= mid * 0.99).reduce((s, b) => s + b.px * b.sz, 0) : 0;
  const askDepth1Pct = mid ? asks.filter((a) => a.px <= mid * 1.01).reduce((s, a) => s + a.px * a.sz, 0) : 0;
  const totalDepth = bidDepth1Pct + askDepth1Pct;
  const imbalancePct = totalDepth > 0 ? Number((((bidDepth1Pct - askDepth1Pct) / totalDepth) * 100).toFixed(2)) : 0;

  return {
    coin: raw?.coin || String(coin || "").toUpperCase(),
    bestBid,
    bestAsk,
    mid,
    spreadBps,
    bidDepth1PctUsd: Math.round(bidDepth1Pct),
    askDepth1PctUsd: Math.round(askDepth1Pct),
    imbalancePct,
    topBids: bids.slice(0, 5),
    topAsks: asks.slice(0, 5),
  };
}

/** Pure transform: summarize clearinghouseState into account equity, margin ratio, and open positions. */
export function parseTraderState(raw, address) {
  const ms = raw?.marginSummary || raw?.crossMarginSummary || {};
  const accountValueUsd = Number(ms.accountValue || 0);
  const totalNtlPosUsd = Number(ms.totalNtlPos || 0);
  const totalMarginUsedUsd = Number(ms.totalMarginUsed || 0);
  const withdrawableUsd = Number(raw?.withdrawable || 0);
  const marginRatioPct = accountValueUsd > 0 ? Number(((totalMarginUsedUsd / accountValueUsd) * 100).toFixed(2)) : 0;

  const positions = (raw?.assetPositions || [])
    .map((ap) => ap?.position || ap)
    .filter((p) => p && Number(p.szi) !== 0)
    .map((p) => {
      const szi = Number(p.szi);
      return {
        coin: p.coin,
        side: szi > 0 ? "LONG" : "SHORT",
        size: Math.abs(szi),
        entryPx: Number(p.entryPx),
        positionValueUsd: Number(Number(p.positionValue || 0).toFixed(2)),
        unrealizedPnlUsd: Number(Number(p.unrealizedPnl || 0).toFixed(2)),
        roePct: Number((Number(p.returnOnEquity || 0) * 100).toFixed(2)),
        leverage: p.leverage?.value ?? null,
        leverageType: p.leverage?.type ?? null,
        liquidationPx: p.liquidationPx != null ? Number(p.liquidationPx) : null,
      };
    })
    .sort((a, b) => b.positionValueUsd - a.positionValueUsd);

  const totalUnrealizedPnlUsd = Number(positions.reduce((s, p) => s + p.unrealizedPnlUsd, 0).toFixed(2));

  return {
    address: String(address || "").toLowerCase(),
    accountValueUsd: Number(accountValueUsd.toFixed(2)),
    totalNotionalUsd: Number(totalNtlPosUsd.toFixed(2)),
    totalMarginUsedUsd: Number(totalMarginUsedUsd.toFixed(2)),
    marginRatioPct,
    withdrawableUsd: Number(withdrawableUsd.toFixed(2)),
    totalUnrealizedPnlUsd,
    openPositionsCount: positions.length,
    positions,
  };
}

export async function getMarkets({ limit = 25, sort = "volume", minOi = 0, opts = {} } = {}) {
  const raw = await info({ type: "metaAndAssetCtxs" }, opts);
  let rows = parseMarkets(raw).filter((m) => m.openInterestUsd >= minOi);
  if (sort === "oi") rows.sort((a, b) => b.openInterestUsd - a.openInterestUsd);
  else if (sort === "change") rows.sort((a, b) => Math.abs(b.change24hPct || 0) - Math.abs(a.change24hPct || 0));
  else if (sort === "funding") rows.sort((a, b) => Math.abs(b.fundingAprPct || 0) - Math.abs(a.fundingAprPct || 0));
  else rows.sort((a, b) => b.volume24hUsd - a.volume24hUsd);
  return rows.slice(0, limit);
}

export async function getFundingRates({ limit = 20, sort = "abs", minOi = 100000, opts = {} } = {}) {
  const raw = await info({ type: "metaAndAssetCtxs" }, opts);
  let rows = parseMarkets(raw).filter((m) => m.fundingAprPct != null && m.openInterestUsd >= minOi);
  if (sort === "high") rows.sort((a, b) => b.fundingAprPct - a.fundingAprPct);
  else if (sort === "low") rows.sort((a, b) => a.fundingAprPct - b.fundingAprPct);
  else rows.sort((a, b) => Math.abs(b.fundingAprPct) - Math.abs(a.fundingAprPct));
  return rows.slice(0, limit);
}

export async function getOrderBook(coin, opts = {}) {
  const sym = String(coin || "").trim().toUpperCase();
  if (!sym) throw new Error("Provide a coin ticker, e.g. BTC, ETH, SOL, HYPE.");
  const raw = await info({ type: "l2Book", coin: sym }, opts);
  return parseOrderBook(raw, sym);
}

export async function getTrader(address, opts = {}) {
  if (!isEvmAddress(address)) throw new Error(`"${address}" is not a valid 0x EVM wallet address.`);
  const raw = await info({ type: "clearinghouseState", user: address.toLowerCase() }, opts);
  return parseTraderState(raw, address);
}

export async function getFills(address, { limit = 20, opts = {} } = {}) {
  if (!isEvmAddress(address)) throw new Error(`"${address}" is not a valid 0x EVM wallet address.`);
  const raw = await info({ type: "userFills", user: address.toLowerCase() }, opts);
  const list = Array.isArray(raw) ? raw.slice(0, limit) : [];
  return list.map((f) => ({
    time: f.time ? new Date(f.time).toISOString() : null,
    coin: f.coin,
    side: f.side === "B" ? "BUY" : "SELL",
    dir: f.dir || null,
    px: Number(f.px),
    sz: Number(f.sz),
    notionalUsd: Number((Number(f.px) * Number(f.sz)).toFixed(2)),
    closedPnlUsd: Number(Number(f.closedPnl || 0).toFixed(2)),
    feeUsd: Number(Number(f.fee || 0).toFixed(4)),
  }));
}

export async function getSpotBalances(address, opts = {}) {
  if (!isEvmAddress(address)) throw new Error(`"${address}" is not a valid 0x EVM wallet address.`);
  const raw = await info({ type: "spotClearinghouseState", user: address.toLowerCase() }, opts);
  return (raw?.balances || [])
    .map((b) => ({ coin: b.coin, total: Number(b.total), hold: Number(b.hold), entryNtlUsd: Number(b.entryNtl || 0) }))
    .filter((b) => b.total > 0);
}
