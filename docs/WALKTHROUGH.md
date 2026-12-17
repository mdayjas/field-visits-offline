# Walkthrough

Plain-language notes for talking through this app. Read `src/sync.ts` and `src/VisitsProvider.tsx` before the interview. Those two files are the product.

## What the app is

A field agent logs a shop visit on their phone. The network is often missing. The visit must still be there after a restart, and it must sync later without creating a second copy.

Two screens:

- **Today's visits** (`src/app/index.tsx`)
- **Log a visit** (`src/app/log.tsx`)

## File by file

### `src/app/_layout.tsx`

The root of the app. It wraps every screen in `VisitsProvider` and shows a stack with two titles. Expo Router treats each file under `src/app` as a route. `index.tsx` is `/`. `log.tsx` is `/log`.

### `src/theme.ts`

Colors, the shared primary button, and a 520-point column width so a tablet does not stretch the form into a wide bar.

### `src/app/index.tsx`

Loads nothing by itself. It reads visits from context, keeps the ones whose `createdAt` is today in the phone's local timezone, and renders them. It also shows the connection, the "pretend there is no signal" switch, the pending count, and **Sync now**.

Loading, empty, and "couldn't load" are separate branches before the list. A failed sync is shown on the visit, not as a full-screen error, because the other visits are still fine.

### `src/app/log.tsx`

Shop name and outcome are required. The note and the photo are optional. `draftErrors` decides the messages. Save calls `addVisit` and then goes back. A ref blocks a double tap so two taps do not create two visits.

The photo uses `expo-image-picker`. The screen stores the local `uri` string. It does not upload bytes.

### `src/components/VisitCard.tsx`

One visit. The badge is the sync status. **Retry** is only on a failed visit, and it is disabled while the app is offline.

### `src/types.ts`

The visit shape. `syncStatus` is `pending`, `syncing`, `synced`, or `failed`. `VisitPayload` is the smaller object the endpoint receives. Attempt counts and errors stay on the phone.

### `src/visit.ts`

Small pure helpers: create an id, validate a draft, build a new `pending` visit, decide which visits are today, count the ones that are not synced, format labels. No React in this file.

### `src/storedVisits.ts`

Turns the JSON string into visits and back. A visit saved as `syncing` comes back as `pending`, because that request never finished. Broken JSON throws a clear error instead of being wiped.

### `src/storage.ts`

The only file that imports AsyncStorage. `loadVisits` and `saveVisits`. The key is `field-visits.v1`.

### `src/network.ts`

`isDeviceOnline` reads the snapshot from `expo-network`. If `isInternetReachable` is a boolean, that answer wins. A completely empty snapshot is treated as online so a failed check does not trap the queue.

### `src/fakeApi.ts`

The fake server. `createFakeApi` returns an object with `syncVisit`. It sleeps, returns an error when `isOnline()` is false, rolls a random failure, or stores the payload in a `Map` keyed by the client id. A second call with that id returns `{ ok: true, duplicate: true }` and does not add another row.

### `src/sync.ts`

The queue. This is the file to be able to explain line by line.

`shouldSyncVisit` is the rule for "does this one go out on this pass?"

`backoffDelayMs` is the wait after a failure.

`syncVisits` loops. For each due visit it marks the in-memory copy `syncing`, calls the endpoint, then marks `synced` or `failed`. `onUpdate` lets the screen show the badge change. The returned array is what gets saved.

### `src/syncClient.ts`

One `createFakeApi(...)` for the running app. The accepted-id map survives a React remount. Tests do not use this file. They build their own endpoint so each test starts clean.

### `src/VisitsProvider.tsx`

The adapter between the screens and the pure functions.

- On startup it loads AsyncStorage.
- It listens to `expo-network` and to `AppState`.
- The demo switch flips the same online flag the queue reads.
- `addVisit` builds a pending visit, saves the list, then syncs that id.
- `runSync` is used for Sync now, retry, foreground, reconnect, and the backoff timer.
- A module-level promise chain runs those tasks one at a time.

The provider is the part that is not unit tested. It is deliberately thin.

### `src/__tests__/sync.test.ts` and `visitRules.test.ts`

Jest, in Node, through Babel so TypeScript types are stripped. No simulator. `npm test`.

### `app.json`, `package.json`

App name, the `field-visits` URL scheme, the image picker permission strings, and `main: expo-router/entry`. `npm start` is `expo start`.

## Data flow: from Save to Synced

1. The agent fills in the shop and an outcome and taps **Save visit**.
2. `draftErrors` checks the fields. A bad form does not write anything.
3. `buildVisit` makes a visit with a new id, `createdAt` set to now, `syncStatus: 'pending'`, `attempts: 0`.
4. `addVisit` puts that visit at the front of the list and writes the whole list to AsyncStorage.
5. The screen goes back. The visit is already on the phone, even if the next step fails.
6. `runSync({ force: true, onlyId })` runs if the app is online.
7. `syncVisits` sets the badge to **Syncing** and calls `syncApi.syncVisit` with the payload. The payload's `id` is the client id.
8. The fake endpoint waits ~700ms. It may return a random error, an offline error, or success.
9. Success: the visit becomes `synced`, `attempts` goes up, `lastError` is cleared, `syncedAt` is set. The list is written to AsyncStorage again.
10. Failure: the visit becomes `failed`, `lastError` is the message, and `nextAttemptAt` is now plus the backoff. The list is written.
11. A timer fires at `nextAttemptAt` and calls `runSync({ force: false })`. Only due visits go out.
12. **Sync now**, a retry tap, the app coming to the foreground, or the network coming back calls `runSync({ force: true })`. The wait is skipped.
13. If the first request actually reached the server but the phone never saw the response, the visit is still `failed` or `pending`. The retry sends the same id. The endpoint finds it in the map and returns success without storing a second copy.

## Decisions and trade-offs

**AsyncStorage, one JSON list.** Easy to open and explain. Every save rewrites every visit. That is acceptable for a day's work and a bad fit for thousands of rows. See the README for the change I would make.

**Pure sync function, React only at the edge.** The flaky part of this app is the queue. Keeping it free of components means the tests can pass a clock and an endpoint and assert the next status. The provider is where timers and listeners live.

**In-memory fake server.** It shows latency, random failure, offline failure, and idempotency without a second process. It forgets accepted ids when the JS process dies. The phone does not forget the visits. After a restart, a visit that was already `synced` is not sent again. A visit that was still `pending` is sent to a fresh map, so it is stored once in that new session.

**Backoff versus immediate retry.** Automatic retries wait, so a dead server is not hit in a tight loop. A person tapping **Sync now**, or the phone coming back online, should not sit through that wait. `force` is that distinction.

**Today is a filter, not a delete.** Yesterday's unsynced visit is hidden on the home screen and still included in the sync pass. The header says so when that happens.

**Photos stay local.** Uploading files would need a multipart request and a place to put the bytes. The task only needs the visit to survive a dropped network. The URI is enough to show the stretch, and the limitation is written down.

**Expo Router.** Two files, one stack. I did not add a state library. Context holds one list.

**SDK 58.** It matches the Expo Go that is on the stores in December 2026.

## Questions they may ask

### 1. Why save on the phone before calling the server?

Because the network is the unreliable part. If we waited for the server before showing the visit, a dropped request would lose the log. The phone is the source of truth until a sync succeeds. The server is a copy.

### 2. What stops a retry from creating two visits?

The id is created on the phone and sent every time. The endpoint stores visits by that id. The second call returns success and does not insert again. The client also refuses to send a visit whose status is already `synced`. Both sides matter: the client avoids extra calls, the server protects the case where the success response was lost.

### 3. What if the app is killed while the badge says Syncing?

The saved record is not updated to `syncing`. We only write the list when the pass finishes. On the next launch the visit is still `pending` or `failed`, and it is tried again. If an older build had saved `syncing`, `parseStoredVisits` turns it back into `pending`.

### 4. Why have backoff at all if Sync now ignores it?

Backoff is for the automatic loop. Without it, a 30% failure rate would retry as fast as the timer can fire. Sync now is a person asking. Coming back online is a new chance, not the same failure repeating. Those paths pass `force: true`.

### 5. What is the difference between the switch and airplane mode?

Both set the flag the queue reads to offline. Airplane mode (or a real signal drop) comes from `expo-network`. The switch forces offline even when that reading says online, so you can demo the failure on a desk with Wi-Fi. The fake endpoint also checks the same flag, so a call that sneaks through still fails.

### 6. Why does the home screen hide yesterday's visits?

The brief asks for today's visits. Deleting yesterday would throw away a failed sync. Filtering keeps the list honest and leaves the old rows in storage, where the queue can still send them. The line under the header appears when an older visit is still waiting.

### 7. Why isn't the sync loop inside the screen?

The screen would be hard to test, and a timer inside a component is easy to run twice. `syncVisits` takes data in and returns data out. The provider owns the listeners. The tests import the function and never render React Native.

### 8. What breaks first if this talks to a real API?

The photo, the in-memory id map, and the full-list write. The server would need to store client ids in a database or the "lost response" retry duplicates rows after a restart. The photo URI on the phone means nothing to a server; the file has to be uploaded. And writing the entire JSON blob on every shop will get slow and racy once more than one writer exists. I would move to one row per visit before adding accounts or a background sync.

## What I would say if I could change one thing

Replace the single AsyncStorage string with one SQLite row per visit. The queue, the client id, and the screens can stay. The storage calls get narrower: insert on save, update the status columns after a sync.
