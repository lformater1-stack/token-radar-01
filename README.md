# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/lformater1-stack/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/lformater1-stack/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A deterministic token launch radar. It reads a sealed snapshot of 758 protocols, finds the ones that record no token yet (wrapped, staked and bridged products excluded), prices each one against tokened peers in its own category using the median market-cap-to-TVL multiple, then adjusts for 7-day momentum, time tracked with no token, and chain breadth. The result is a board of 180 pre-token protocols ranked by implied launch value — the full 40-protocol watchlist included — and every row carries a concrete farm plan with amounts, costs and durations. The same run renders an offline dashboard (ranked board, per-protocol detail, filtered views) with no network calls, and the whole output is byte-for-byte reproducible inside 120 seconds on one CPU.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=5sn3afx5&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
