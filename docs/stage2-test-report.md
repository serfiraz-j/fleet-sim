# Stage 2 verification status

The Stage 2 source is prepared as an overlay on `serfiraz-j/fleet-sim` main at `2173690`.

## Checks executed in the assistant environment

- 8 tests passed using local TypeScript transpilation and Node's test runner. These cover deterministic serials, CLI settings, random walk, battery bounds, temporary alarms, HTTP 201/409 idempotence, 400/500/network failures, and a real local HTTP mock server handling 100 POSTs across two seed runs.
- `tsc --noEmit` passed against a **minimal local MQTT type stub**, not the actual npm dependency. This is a preliminary type check, not the authoritative repository typecheck.
- A 50-device smoke run with a **fake MQTT client** observed 50 connections and 50 shutdown callbacks. This is NOT an actual EMQX test.

## Not executed or not verifiable from this environment

- `npm ci`, real `npm run lint` and `npm run format:check` with repository dependencies.
- EMQX / Docker 50-client 10-minute run and actual LWT screenshot.
- Actual Device Management API + PostgreSQL seed calls; mock HTTP/API was tested instead.

CI workflow included in the overlay runs `npm ci`, `typecheck`, `lint` and `test` after pushing the branch. PR must report real CI statuses and provide real MQTT and API evidence rather than claiming unperformed tests.
