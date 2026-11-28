# token-radar

[![make.fun bounty](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![make.fun rank](https://make.fun/badge/token-radar-01/a5044673838-gif/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![make.fun reward](https://make.fun/badge/token-radar-01/a5044673838-gif/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

Entry for make.fun's **"Build the best token launch radar"** bounty ($1,325 in USDC).

A radar for protocols that record no token yet. Each of the 198 ranked rows
carries an implied value computed from the snapshot's own figures — TVL, the
seven-day change, and how long the protocol has run with no token — plus a
concrete four-step farm plan. All 40 watchlist protocols are covered, and the
dashboard keeps the 24 largest already-launched protocols on a separate tab,
never ranked: a token that trades already has a market price.

## The model

Implied value = TVL × multiple. The multiple starts at 0.55, moves with the
7-day change (clamped −25% to +60%, weight 1.2), is clamped to 0.15–5.0,
then multiplied by a maturity factor (0.75 under 90 days, 0.95 under a year,
1.05 under two years, 1.15 beyond). No protocol name is special-cased: the
same arithmetic scores every row. A board row must also be a genuine launch
candidate: wrapped, staked or bridged products of tokens that already trade,
centralised exchanges, versioned copies and exchange-named products are left
out — the watchlist's own rule, applied to the whole board. See `lib/model.ts`
(`valueProtocol`, `isLaunchCandidate`).

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

Requires Node 22.18+ (standard library only, no network at runtime). The
program writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and
`dossier.json` to the output directory. Two runs write byte-identical
`board.json` and `dossier.json`.

## Layout

- `main.ts` — entrypoint: reads the snapshot, builds the board, writes outputs.
- `lib/model.ts` — the value model, the farm-plan generator, the board builder.
- `vendor/makefun-board.ts` — make.fun's dossier library, unchanged.
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js`. No network.
- `screenshots/` — three real renders: the board, a protocol detail view, a filtered view.
