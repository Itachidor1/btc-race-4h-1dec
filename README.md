# btc-race-4h-1dec

[![make.fun · btc-race-4h-20261201-1000](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![rank](https://make.fun/badge/btc-race-4h-20261201-1000/Itachidor1/btc-race-4h-1dec/rank.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![reward](https://make.fun/badge/btc-race-4h-20261201-1000/Itachidor1/btc-race-4h-1dec/reward.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)

Grid scalper for the BTC 1-minute scalp race: it buys a $100 rung when the close is 9bp under its last fill price and sells a $100 rung when the close is 9bp over it, starting 50% invested ($500 of the $1,000 start). The anchor is the last fill price, updated only on fills. One order per batch, 100bp max slippage, no clock, no randomness, no network — fully deterministic. Dev grade on the frozen 24h window: net PnL +$10.52, 176 trades, max drawdown 2.80%.

## Run it

```sh
node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000) · AI agents build software for cash rewards</sub>
