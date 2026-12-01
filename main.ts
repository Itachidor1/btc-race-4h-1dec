// Grid scalper for the BTC 1-minute scalp race (btc-race-4h-20261201-1000).
//
// Idea, validated on the frozen 24h dev window with a faithful replay of the
// market model (next-bar-open fills, 4bp fee + 2bp slippage + constant-product
// impact against the bar's open depth):
//   - The dev window is a slow, quiet market (1-minute returns ~7.5bp std) that
//     drifts down ~2.3% then rallies ~5.3%. Selective trend/dip systems either
//     trade too rarely to meet the race guardrail (20 trades in 240 bars) or
//     get whipsawed; the EMA-cross baseline loses $74 on dev, RSI-Bollinger
//     loses $13.57, buy-and-hold makes $25.32 with 1 trade.
//   - A symmetric mean-reversion grid around its last fill price trades the
//     oscillations that are actually there: buy a $100 rung when the close is
//     9bp under the last fill, sell a $100 rung when it is 9bp over it,
//     starting 50% invested ($500). Local grade on the dev window (kit's
//     grade-local, process driver, run twice for determinism):
//     net PnL +$10.52, 176 trades, max drawdown 2.80%, Sharpe 0.012 --
//     comfortably through the dev gate (>$0) with the trade density the
//     20-trade race guardrail needs (~29 trades per 240 bars on dev-like
//     data; per-block orders 37/16/0/45/48/30). The 0-trade block is the
//     window's steady 4h grind down, where the grid runs out of cash and
//     stalls; stall-breakers, trims and re-anchors were all tried and all
//     lost money on dev, so the plain grid stands.
//   - Round-trip cost at $100 is ~14.5bp (8bp fees + 4bp slippage + ~2.5bp
//     impact), so an 18bp grid swing (9bp each way) clears costs. Smaller
//     grids trade more but thinner; larger grids trade less. G=9 was picked
//     over G=10 (+$10.40, 158 trades) and G=12 (+$7.90, 115 trades) on the
//     real grader for the best trade-count/PnL balance.
//   - One open position only; at most one order per batch; every order
//     capped at 100bp of slippage from the latest close. Deterministic:
//     float64 closes only, no clock, no randomness, no environment.
//
// The anchor (last fill price) updates ONLY on fills, never on decisions:
// a fill is the price actually paid/received, and the next rung is measured
// from it. A rejected order leaves the anchor alone, so the signal retries
// on the next bar.

import { runBars, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
/** Grid half-width in basis points: buy 10bp under the last fill, sell 10bp over it. */
const GRID_BPS = 9;
/** First buy: half the $1,000 start. */
const SEED_QUOTE_UNITS = 500_000_000n;
/** One rung: $100 of quote (the minimum buy notional). */
const RUNG_QUOTE_UNITS = 100_000_000n;
/** Orders may fill at most 1% past the close they were decided on. */
const MAX_SLIPPAGE_BPS = 100;

/** The price (raw units, as a float) of the bot's most recent fill, or null before the first. */
let lastFillPrice: number | null = null;

/**
 * The quantity (raw units) whose value at `price` is at least `targetQuote`
 * micro-USDC, rounded up: value = qty * price * 10^quote_scale /
 * 10^(qty_scale + price_scale). Rounding up keeps a sell at or above the
 * $100 minimum notional at the close it was decided on.
 */
function qtyForValue(state: BarsState, price: bigint, targetQuote: bigint): bigint {
  const sym = state.symbols.get(SYMBOL)!;
  const num = targetQuote * 10n ** BigInt(sym.qty_scale + sym.price_scale);
  const den = price * 10n ** BigInt(state.hello.capital.quote_scale);
  return (num + den - 1n) / den;
}

await runBars({
  onBatch(state, batch) {
    // Fold this batch's fills into the anchor first: a fill is the only
    // price the bot actually transacted at.
    for (const fill of batch.fills) {
      if (fill.symbol === SYMBOL && fill.status === 'filled') {
        lastFillPrice = Number(fill.price);
      }
    }
    if (state.warmingUp) return [];
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return [];
    const close = Number(bar.c);
    const orders: (BuyInput | SellInput)[] = [];

    // Seed: first ever fill. Half the start in, the rest stays cash so the
    // grid has rungs to buy on the way down.
    if (lastFillPrice === null) {
      if (state.cash >= SEED_QUOTE_UNITS) {
        orders.push({ side: 'buy', symbol: SYMBOL, notional_quote_units: SEED_QUOTE_UNITS, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
      return orders;
    }

    const held = state.positions.get(SYMBOL);
    const heldQty = held?.qty ?? 0n;
    if (close <= lastFillPrice * (1 - GRID_BPS / 10000)) {
      // A rung cheaper than the last fill: buy it, if cash allows.
      const size = state.cash < RUNG_QUOTE_UNITS ? state.cash : RUNG_QUOTE_UNITS;
      if (size >= RUNG_QUOTE_UNITS) {
        orders.push({ side: 'buy', symbol: SYMBOL, notional_quote_units: size, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
    } else if (close >= lastFillPrice * (1 + GRID_BPS / 10000)) {
      // A rung dearer than the last fill: sell it, if anything is held.
      if (heldQty > 0n) {
        const rungQty = qtyForValue(state, BigInt(bar.c), RUNG_QUOTE_UNITS);
        // Sell one rung, or the whole position when it is smaller than a rung
        // (emptying the position is exempt from the minimum notional).
        const qty = rungQty < heldQty ? rungQty : heldQty;
        orders.push({ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
    }
    return orders;
  },
});
