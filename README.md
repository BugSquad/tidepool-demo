# Tidepool

A tiny command-line tide table for three harbours. It is the demo project used
in the [Mezkaa](https://github.com/BugSquad/mezkaa.ai) manual.

## Install

Requires Node.js 18 or later. Once Tidepool is published to npm, run it from
any folder without cloning the repository:

```sh
npx tidepool <port>
```

For example:

```sh
npx tidepool gull-point
```

## Run from source

```sh
node src/cli.js --list
node src/cli.js gull-point 2026-03-14
node src/cli.js gull-point 2026-03-14 --units ft
npm test
```

Add `--next` after a port, instead of a date, for the next high and low water
from now and the time left until each. A water after midnight UTC shows its
date as well as its time. `--units` and `--format` work with it too; JSON and
CSV rows carry `port, at, time, type, height, unit, timezone, minutesLeft`.

```sh
node src/cli.js gull-point --next
```

```text
Gull Point, next tides from 12:32 UTC
  high 14:37 UTC, in 2 h 05 min, 4.2 m
  low 20:49 UTC, in 8 h 17 min, 0.6 m
```

Heights default to metres. Add `--units ft` (or `--units=ft`) anywhere on the
command line for feet, or `--units m` for metres, in any output format.

Add `--format text|json|csv` (or `--format=<value>`) anywhere on the command
line to choose the output; `--json` is short for `--format json`. Text is the
default.

```sh
node src/cli.js gull-point 2026-03-14 --json
node src/cli.js --format=csv gull-point 2026-03-14
node src/cli.js --list --format csv
```

JSON prints an array of rows, and CSV a header line then one line per row,
with the fields `port, date, at, time, type, height, unit, timezone`. `at` is
the full UTC instant with seconds (e.g. `2026-01-01T09:24:30.000Z`); `time` is
`HH:MM` with the seconds dropped. `--list` gives `id, name` in either format.
Errors go to stderr in every format.

The predictions come from a simple model and are not for navigation.
