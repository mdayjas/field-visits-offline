# Field Visits

A phone app for a field agent who logs shop visits during the day. The visit is saved on the phone first. When there is a signal it syncs to a fake endpoint, and it retries if that fails.

Clone: https://github.com/mdayjas/field-visits-offline

This is an Expo SDK 58 app (React Native 0.88). SDK 58 is the current stable release that matches Expo Go on the App Store and Play Store. SDK 59 is in beta, and the store copy of Expo Go stays on SDK 58 until early January 2027, so this project stays on 58 so a reviewer can open it in Expo Go.

There is no `ios` or `android` directory. Expo Go runs the JavaScript. Native projects are generated only if you later run `npx expo prebuild`.

## Run

```bash
npm install && npm start
```

Then:

- press `a` for an Android emulator
- press `i` for the iOS simulator (macOS)
- or scan the QR code with Expo Go (SDK 58)

No store account is required.

## Tests

```bash
npm test
```

The tests run in Node. They cover the sync queue, backoff, the offline stop, and the fake endpoint. They do not need a simulator.

Typecheck:

```bash
npm run typecheck
```

## How to see a retry

1. Log a visit with a shop name and an outcome. It shows **Not synced**, then **Syncing**, then **Synced** or **Sync failed**.
2. Turn on **Pretend there is no signal**. New visits stay on the phone. **Sync now** waits.
3. Turn the switch off, or pull to refresh. Failed visits retry.
4. Close the app and open it again. The visits are still there.

The fake endpoint waits about 700ms, fails about 30% of the time, and always fails while the app is offline. A real signal loss and the demo switch do the same thing to the queue: sync does not run.

## Project structure

```
src/app/_layout.tsx          Stack navigation and the visits provider
src/app/index.tsx            Today's visits
src/app/log.tsx              Log one visit
src/components/VisitCard.tsx One row: shop, outcome, sync badge, retry
src/VisitsProvider.tsx       Load, save, and decide when to sync
src/storage.ts               AsyncStorage read and write
src/storedVisits.ts          JSON shape, including the "syncing" reset
src/visit.ts                 Ids, validation, "today", labels
src/sync.ts                  Queue, backoff, retry rules
src/fakeApi.ts               In-memory endpoint
src/syncClient.ts            The one fake server for this app session
src/network.ts               Online / offline from the device reading
src/theme.ts                 Colors and the shared button styles
src/__tests__                Jest tests for the queue and the rules
docs/WALKTHROUGH.md          File-by-file notes for the interview
```

## Design decisions

### Why AsyncStorage

A day of visits is a short list. One JSON blob under the key `field-visits.v1` is easy to read and it survives a restart. The screens never talk to AsyncStorage directly. They call `loadVisits` and `saveVisits`.

### Save first, sync second

Logging a visit writes it as `pending` before any network call. If the app is killed, the visit is still on the phone. Sync status, attempt count, last error, and the next retry time live on the visit.

### Sync, retry, backoff, idempotency

`syncVisits` in `src/sync.ts` is a plain function. The UI passes in the visits, a clock, an `isOnline` check, and an endpoint. Tests use the same function with a scripted endpoint.

- Pending visits are sent. Synced visits are not sent again.
- A failed visit waits. The wait is 1s, 2s, 4s, 8s, 16s, then 30s.
- **Sync now**, opening the app, returning to the app, and coming back online skip the wait and try immediately.
- The automatic timer uses the wait. It does not hammer the endpoint while you stay on the failed screen.
- Each attempt sends the same client id (`crypto.randomUUID()` when the runtime has it).
- The fake endpoint keeps a map of accepted ids. The same id returns success and is not stored twice. That is what makes a retry safe if the first response was lost.
- While offline, the queue stops and does not count an attempt. The fake endpoint also refuses if it is asked while offline.
- Visits are sent one at a time. One failure does not block the next shop. A drop in signal does stop the rest of the pass.
- Saves and syncs share one queue so they cannot overwrite each other's list.

The "syncing" badge is only in memory. The saved file is updated when the pass finishes. If the app dies mid-request, the stored visit is still `pending` or `failed`. On load, a leftover `syncing` status is turned back into `pending` so it cannot get stuck.

### Offline detection

`expo-network` reports the device connection, including when it comes back. `isDeviceOnline` prefers `isInternetReachable` when the platform sends it.

The switch **Pretend there is no signal** forces offline even when the phone is online. The header shows online or offline and how many visits are not synced, including ones from earlier days that are not on today's list.

## Where I stopped

- The photo is the image picker's local URI. It is not uploaded. The cache can drop that file later.
- The fake server's accepted ids live in memory. They reset when the JavaScript process restarts. A real server would store the client id.
- There is no login, no request timeout, and no sync while the app is fully closed.
- Today's screen hides older visits. They stay saved and still sync.
- Tests cover the queue and the storage format. They do not render the screens.
- There is no screen recording.

## One thing I would change

I would stop rewriting the whole visit list on every save. AsyncStorage is one key and one string, which is why it is fine here. The first change I would make is one `expo-sqlite` row per visit, updated by id. Syncing one shop would not rewrite the others, and "today" would be a query.

## What I would do next

Copy each photo into the app's documents folder, then upload the file instead of the local path. Point `SyncApi` at a real endpoint that stores the client id as the idempotency key. Add a screen for earlier days, and a timeout so a hung request cannot leave a visit on **Syncing**.
