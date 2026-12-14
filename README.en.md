# BCN Pulse

[Español](README.md)

BCN Pulse is a web app that puts official Barcelona data on bike sharing, air quality, traffic and roadworks on one map, neighbourhood by neighbourhood. It is for residents and local organisations who want figures they can cite, with no invented or interpolated values.

This is a portfolio project: the client and the [briefing](bcn-pulse-briefing-cliente.md) (in Spanish) are fictional; the data is real.

<!-- Screenshots pending: see docs/img/README.md
![Map of Barcelona with the Bicing layer](docs/img/mapa.png)
![Neighbourhood summary](docs/img/barrio.png)
![Station history](docs/img/historico.png)
![BCN Pulse on a phone](docs/img/movil.png)
![App walkthrough](docs/img/demo.gif)
-->

## What it does

- **Bicing (bike sharing):** mechanical bikes, electric bikes and free docks per station, from the official GBFS feed. Works with no configuration.
- **Air quality:** measuring stations, from Open Data BCN, with their category from the Catalan Government's ICQA table. No configuration needed either.
- **Traffic:** state of the main road sections, from Open Data BCN: flowing, dense, congested or closed. Works with no configuration.
- **Roadworks:** location, dates and impact, stating which fields the source does not publish.
- **Summary and history** for each of the 73 neighbourhoods, with gaps left visible.
- **Email alerts** for bad air or new roadworks, with address verification, at most one message a day and one-click unsubscribe.
- **Export** of the data as CSV and of the chart as an image.
- **Catalan and Spanish** interface, including exported charts.

The roadworks layer currently needs you to provide the URL of its source. Without it, it shows as unavailable.

## Running it locally

You need Node.js 22.13 or later. There are no dependencies to install and no build step.

```bash
npm start
```

Open <http://localhost:4173>.

To configure sources or email, copy `.env.example` to `.env`, fill in what you need and start it with:

```bash
node --env-file=.env server.js
```

### Tests

```bash
npm test
npm run typecheck
```

`npm test` uses `node:test` and calls no external source. `npm run typecheck` only checks syntax.

## Architecture

```
official source → layer normaliser → HTTP server → SVG map in the browser
                                         ↓
                        SQLite (history, alerts, known roadworks)
```

- **One adapter per layer.** Each source is translated into a common format that keeps its provenance and published time. The interface knows nothing about external formats. Bicing, air and traffic have their sources built in; the one for roadworks is pending.
- **Domain** (`src/domain.js`): normalises the data and decides when it is out of date. Air classification lives in `src/air-quality.js`.
- **Server** (`server.js`): plain Node HTTP, no framework. If a source fails, it serves the last valid data marked as out of date.
- **Database** (`src/storage.js`): SQLite through `node:sqlite`, stored in `data/`, outside git.
- **Interface** (`public/`): HTML, CSS and JavaScript with no npm dependencies and a custom SVG map.

Design decisions are in [`docs/adr/`](docs/adr/), the vocabulary in [`GLOSSARY.md`](GLOSSARY.md) and data handling in [`docs/metodologia.md`](docs/metodologia.md), all in Spanish.

## Data and licences

Licences checked on the official pages on 14 December 2026.

| Data | Source | Licence |
|---|---|---|
| Bike sharing | [Bicing GBFS](https://barcelona.publicbikesystem.net/customer/gbfs/v2/gbfs.json) | The feed declares none. The [same data on Open Data BCN](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/estat-estacions-bicing) is CC BY 4.0 but requires a token there |
| Air quality | Open Data BCN: [readings](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/qualitat-aire-detall-bcn) and [stations](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/qualitat-aire-estacions-bcn) | CC BY 4.0 |
| Traffic | Open Data BCN: [road section states](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams) and [road section list](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/transit-relacio-trams) | CC BY 4.0 |
| Roadworks | [Open Data BCN, roadworks](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres) | CC BY 4.0 |
| Neighbourhood boundaries | [Open Data BCN, administrative units](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/20170706-districtes-barris) | CC BY 4.0 |

Source: Ajuntament de Barcelona. The air category table belongs to the Generalitat de Catalunya. Neither is involved in this project or endorses it.

## How it was made

I specify, orchestrate and review; agents write the code. I started with OpenCode and now use Claude Code.

1. The briefing becomes a [specification](.scratch/bcn-pulse/spec.md) and a set of design decisions (ADRs).
2. The specification is split into [tickets](.scratch/bcn-pulse/issues/) with acceptance criteria, each small enough for one session.
3. The agent implements with tests, and each change is reviewed against the project's standards and the specification.
4. I approve the result. The rules the agents follow are in [`CLAUDE.md`](CLAUDE.md) and [`AGENTS.md`](AGENTS.md).

## Known limitations

- Roadworks have no default source yet. The one in the table also needs its own adapter: setting the URL is not enough.
- Road sections with no traffic data are not drawn. On 14 December 2026 that was 191 of 532, and another 5 had no published geometry.
- Air data arrives a little over an hour late, as its source publishes it.
- The server queries the sources when someone visits the site. With no visits, no history is stored and no alerts are sent.
- Permanent email bounces are not detected automatically yet.
- Hourly PM10, PM2.5 and O₃ values are not classified, because the ICQA table requires averages over several hours.
- The manual launch checks are still pending: browsers, 4G performance and comparison with the official sources.

## Licence

The code is released under the [MIT](LICENSE) licence, copyright César Fernández. The data keeps the licence of its source.
