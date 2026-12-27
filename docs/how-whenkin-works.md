# How Whenkin works

Whenkin is a database plus the decisions that change it. This page shows both:

1. **The database:** every table and what it is for.
2. **Everything a person can do:** one graph of every change, from a click to where it ends. A path
   ends either in a **change to the database** (green) or in **nothing changed** (red), with what
   the person sees. A second graph follows an address to what it shows, and a table says where each
   stored value appears on screen.
3. **The boxes:** the app split into 10 boxes, from the address a person types to the database. Each
   box has an input, the decisions it makes, an output, and what it changes in the database.
4. **Decisions and known problems.**

It describes what the app does **today**, read from the code. Each ending has a label (`X1`, `DB1`,
…); the test that proves it carries the same label.

## 1. The database

```mermaid
erDiagram
  events ||--o{ event_windows : "offers"
  events ||--o{ responses : "receives"
  responses ||--o{ availability : "marks"
  events {
    uuid id
    text title
    text description
    text timezone
    enum schedule_mode
    int slot_minutes
    int schedule_revision
    int write_revision
    timestamp created_at
  }
  event_windows {
    uuid id
    uuid event_id
    timestamp starts_at
    timestamp ends_at
  }
  responses {
    uuid id
    uuid event_id
    text name
    text timezone
    int revision
    timestamp updated_at
  }
  availability {
    uuid id
    uuid response_id
    timestamp starts_at
    timestamp ends_at
  }
```

All times are stored as exact moments in UTC.

### `events`: one row per event an organizer created

Created once and never changed afterwards, except `write_revision`. Never deleted by the app, and
never expires.

| Column              | What it is for                                                                                                                                                  | Rules                                                                          |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `id`                | The event's identity, chosen by the server. It is the link: `/e/<id>`.                                                                                          |                                                                                |
| `title`             | The event name.                                                                                                                                                 | 1–100 characters                                                               |
| `description`       | The optional note.                                                                                                                                              | up to 1000 characters; empty if none                                           |
| `timezone`          | The organizer's time zone, e.g. `America/New_York`. The offered hours were typed in this zone.                                                                  |                                                                                |
| `schedule_mode`     | `dates`: specific calendar days. `weekdays`: a typical week (Monday–Sunday).                                                                                    |                                                                                |
| `slot_minutes`      | How long one block of the grid is.                                                                                                                              | 30 for every new event; 15 only for events made by an older version of the app |
| `schedule_revision` | Version of the offered times. Every answer sends it back, and is refused if it differs.                                                                         | always 1: nothing changes it                                                   |
| `write_revision`    | Goes up by 1 on every answer saved or deleted. Bumping it locks the event's row, so two writes to one event happen one after the other, never at the same time. |                                                                                |
| `created_at`        | When the event was created.                                                                                                                                     |                                                                                |

### `event_windows`: the times an event offers, one row per day

For a dated event, "10 March, 9:00 AM–6:00 PM in New York" becomes one row from 14:00 to 23:00 UTC.
For a weekly event, the days are stored on a made-up week, Monday 3 January 2000 to Sunday 9 January
2000, with the hours as typed and no time-zone conversion: "Monday 9:00–18:00" is stored as 3
January 2000, 9:00–18:00.

| Column                 | What it is for                | Rules           |
| ---------------------- | ----------------------------- | --------------- |
| `id`                   | The row's identity.           |                 |
| `event_id`             | Which event offers this time. |                 |
| `starts_at`, `ends_at` | The offered stretch of time.  | end after start |

### `responses`: one row per person who answered an event

| Column       | What it is for                                                                                                                                                      | Rules           |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `id`         | The answer's identity, chosen by the server.                                                                                                                        |                 |
| `event_id`   | Which event this answers.                                                                                                                                           |                 |
| `name`       | The name the person typed. Anyone who opens the link can edit or delete any answer.                                                                                 | 1–60 characters |
| `timezone`   | The person's time zone when they first answered. It stays the same on later edits.                                                                                  |                 |
| `revision`   | Version of this answer: 1 when created, +1 on every edit. An edit or delete must send the version it started from, and is refused if the answer changed in between. |                 |
| `updated_at` | When the answer was last saved. Answers are listed in this order.                                                                                                   |                 |

### `availability`: when each person is free

Each stretch of free time is one row. A save replaces all of a person's rows.

| Column                 | What it is for           | Rules           |
| ---------------------- | ------------------------ | --------------- |
| `id`                   | The row's identity.      |                 |
| `response_id`          | Whose free time this is. |                 |
| `starts_at`, `ends_at` | The free stretch.        | end after start |

## 2. Everything a person can do

Three actions change the database: **Create an event**, **Save Availability** (a new answer or a
change to one), and **Delete an answer**. Every request that changes something passes the same three
server checks first.

```mermaid
flowchart TD
  classDef change fill:#d8f5d8,stroke:#2e7d32,color:#000
  classDef nothing fill:#fde0e0,stroke:#c62828,color:#000
  classDef action fill:#e3ecff,stroke:#3557c4,color:#000

  create(["Organizer clicks Create Event & Get a Link"]):::action
  save(["Someone clicks Save Availability"]):::action
  delete(["Someone clicks Delete &lt;name&gt;"]):::action

  %% Create: the page checks first
  create --> c1{"Event name typed?"}
  c1 -- no --> X1["X1 · Page scrolls to the name and says: Enter an event name before creating your event"]:::nothing
  c1 -- yes --> c3{"At least one day picked?"}
  c3 -- no --> X2["X2 · Choose at least one date on the calendar / day of the week"]:::nothing
  c3 -- yes --> c4{"End later than start?"}
  c4 -- no --> X3["X3 · Choose an end time after the start time"]:::nothing
  c4 -- yes --> gate

  %% Save: the page checks first
  save --> s1{"Name typed?"}
  s1 -- no --> X4["X4 · Enter your name before editing availability"]:::nothing
  s1 -- yes --> s2{"Anything changed since the last save, and no unresolved conflict?"}
  s2 -- no --> X5["X5 · Save is disabled"]:::nothing
  s2 -- yes --> gate

  %% Delete: the page asks first
  delete --> d1{"Confirms Delete in the popup?"}
  d1 -- "no, Cancel" --> X6["X6 · Popup closes"]:::nothing
  d1 -- yes --> gate

  %% Every change: the same three server checks
  gate{"Server: sent from the Whenkin website?"}
  gate -- no --> X7["X7 · Please make changes from the Whenkin website"]:::nothing
  gate -- yes --> rate{"30 changes or fewer this minute from this address?"}
  rate -- no --> X8["X8 · Too many changes at once. Please wait a minute and try again"]:::nothing
  rate -- yes --> read{"Readable?"}
  read -- no --> X9["X9 · The information could not be read. Please try again"]:::nothing
  read -- "yes, a new event" --> e1
  read -- "yes, an answer or a delete" --> a1

  %% Server: new event
  e1{"Every day and hour is a real moment in that time zone?"}
  e1 -- "no: skipped or repeated by daylight saving, unknown time zone, past year 9999" --> X10["X10 · A chosen time is invalid or repeats during a daylight saving change (past 9999: Choose times within the supported year range)"]:::nothing
  e1 -- yes --> e2{"Database accepts it?"}
  e2 -- "no: name empty or too long, note too long, end not after start" --> X11["X11 · Broken: Your change could not be saved. Please try again in a moment"]:::nothing
  e2 -- yes --> DB1["DB1 · events: +1 row · event_windows: +1 row per day · the page opens /e/&lt;id&gt;"]:::change

  %% Server: answers and deletes
  a1{"Event exists?"}
  a1 -- no --> X12["X12 · This event could not be found"]:::nothing
  a1 -- yes --> a2{"Changing or deleting an existing answer: does it exist in this event?"}
  a2 -- "no, delete" --> X13["X13 · Page reloads; if the answer is gone, it is shown as deleted"]:::nothing
  a2 -- "no, save" --> X14["X14 · This response could not be found. Refresh the group and try again"]:::nothing
  a2 -- "yes, or a new answer" --> a3{"Time zone known? Version sent for a change or delete? Free times readable?"}
  a3 -- no --> X15["X15 · Please choose a valid time zone / Please reload this response / The information could not be read"]:::nothing
  a3 -- yes --> a4{"Same schedule version as the event? (always 1)"}
  a4 -- no --> X16["X16 · The event schedule changed. Reload before saving your changes"]:::nothing
  a4 -- yes --> a5{"Changing or deleting: answer still at the version the page started from?"}
  a5 -- "no, someone else changed it" --> X17["X17 · This response changed: select the person again before saving, or review it before deleting · saving blocked until they do"]:::nothing
  a5 -- "yes, or a new answer" --> a6{"Database accepts it?"}
  a6 -- "no: name empty or too long, a stretch ending before it starts" --> X18["X18 · Broken: Your change could not be saved. Please try again in a moment"]:::nothing
  a6 -- "yes, new answer" --> DB2["DB2 · responses: +1 row, revision 1 · availability: +1 row per free stretch · events.write_revision +1"]:::change
  a6 -- "yes, changed answer" --> DB3["DB3 · responses: name replaced, revision +1, updated_at now · availability: all of this person's rows replaced · events.write_revision +1"]:::change
  a6 -- "yes, delete" --> DB4["DB4 · responses: −1 row · availability: that person's rows removed · events.write_revision +1"]:::change
```

One more ending applies to every request: **X19 · no answer from the server within 12 seconds**. The
page says "We couldn't reach Whenkin. Please check your connection and try again", keeps what was
typed, and nothing is changed.

### Looking: what each address shows

Typing or clicking an address never changes the database. This graph follows an address from the
browser to what ends up on screen. Each ending has a label `R1`–`R6`, like the `X` and `DB` labels
above.

```mermaid
flowchart TD
  classDef shown fill:#e3ecff,stroke:#3557c4,color:#000
  classDef nothing fill:#fde0e0,stroke:#c62828,color:#000
  classDef action fill:#e3ecff,stroke:#3557c4,color:#000
  classDef db fill:#d8f5d8,stroke:#2e7d32,color:#000

  url(["Person types or clicks an address"]):::action --> n1{"Nginx: which address?"}
  n1 -- "/" --> R1["R1 · Create page · reads nothing from the database"]:::shown
  n1 -- "/how-it-works, /terms, /privacy" --> R2["R2 · Info page · fixed text · reads nothing"]:::shown
  n1 -- "anything else, including /e/ followed by something that is not an id" --> R3["R3 · Status 404 · That Page Is a Little Off-Grid. · Create an Event button"]:::nothing
  n1 -- "/e/&lt;id&gt;" --> load["Page shows: Finding your shared time… · asks the server for /api/events/&lt;id&gt;"]
  load --> found{"Server: is there an events row with this id?"}
  found -- "no" --> R4["R4 · This event could not be found. · Create an Event button"]:::nothing
  found -- "no answer, or a server error" --> R5["R5 · We Couldn't Open That Event. · the message · Back to Home"]:::nothing
  found -- "yes" --> read[("Server reads: the events row · its event_windows · its responses · their availability · then works out when everyone is free")]:::db
  read --> R6["R6 · The event page, filled in as the table below shows"]:::shown
  R6 --> again["Every 10 seconds, and when the tab comes back into view, the page asks again"]
  again --> found
```

When the page asks again (the loop at the bottom): if the event is gone, the page switches to R4. If
there is no answer or a server error, it keeps showing what it had and tries again later.

**What R6 shows, and where it comes from.** On a wide screen the page has a large card on the left
and a sidebar on the right; on a narrow screen the sidebar moves below the card.

| On screen                                                                                                                    | Where                                                                                                     | Comes from                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| The event name                                                                                                               | Top of the left card, as the heading                                                                      | `events.title`                                                                                                                                   |
| The note                                                                                                                     | Under the name; left out when empty                                                                       | `events.description`                                                                                                                             |
| One column per offered day, headed like "Wed, Mar 10"                                                                        | The grid in the left card; 7 days at a time (3 on a narrow screen), with Previous days / Next days arrows | `event_windows`, shown in the time zone picker's zone, which starts as the computer's own                                                        |
| For a weekly event, one column per offered weekday, headed like "Mon", and "Week" in the corner                              | Same place                                                                                                | `event_windows` on the made-up week; the hours are moved from the organizer's zone (`events.timezone`, at `events.created_at`) to the zone shown |
| One row per block of time, 30 minutes each (15 for old events); blocks a day does not offer are greyed out                   | The grid's rows                                                                                           | `events.slot_minutes` and `event_windows`                                                                                                        |
| **Your Availability** (the view shown first): the blocks marked in this browser                                              | The grid                                                                                                  | Nothing is loaded until the person marks blocks or clicks Edit &lt;name&gt;, which fills it from that answer's `availability`                    |
| **Group Availability**: each block shaded by how many people are free, with a scale from 0 to "N Available"                  | The grid, after clicking Group Availability                                                               | All `availability` rows; N is the number of `responses`                                                                                          |
| "Availability at This Time": "2 of 3 available" and each person, free or not                                                 | A panel by the block, when hovering over or tapping a block in Group Availability                         | `responses.name` and their `availability`                                                                                                        |
| "Responders N", then one row per answer: an initial, the name, the time zone's city, and Edit and Delete buttons             | The sidebar, top                                                                                          | `responses.name`, `responses.timezone`; least recently saved first (`responses.updated_at`)                                                      |
| "When Everyone Is Free": "N shared time periods" and a Highlight Everyone's Free Times button, or "No shared free time yet." | The sidebar, under the responders                                                                         | The server's calculation from `event_windows` and `availability`                                                                                 |
| The shared periods, outlined                                                                                                 | The grid, after clicking Highlight Everyone's Free Times (it switches to Group Availability)              | The same calculation                                                                                                                             |
| The event's address, with a Copy Event Link button                                                                           | A dialog, from the Share Event button at the top of the page                                              | `events.id`                                                                                                                                      |

Read but never shown: `events.schedule_revision` and each answer's `revision` (only sent back when
saving or deleting). Never sent to the browser at all: `events.write_revision`, and the `id` columns
of `event_windows` and `availability`.

Other things that only change this browser's screen: **Edit &lt;name&gt;** loads that person's
answer into the form (if the form has unsaved changes, it refuses: "Save your changes before
switching responses."); the **time zone picker** re-draws every time in another zone; the **language
picker** switches between English and Chinese.

## 3. The boxes

A person is at the top, the database at the bottom. Every request passes through these boxes; each
one only talks to its neighbours.

```mermaid
flowchart TD
  classDef browser fill:#e3ecff,stroke:#3557c4,color:#000
  classDef server fill:#fff4d6,stroke:#b7791f,color:#000
  classDef db fill:#d8f5d8,stroke:#2e7d32,color:#000

  person(["Person"]) -- "types or clicks an address" --> B1["1 · Address → page"]:::browser
  B1 -- "/" --> B2["2 · Create page"]:::browser
  B1 -- "/e/&lt;id&gt;" --> B3["3 · Event page"]:::browser
  B1 -- "/how-it-works, /terms, /privacy" --> B4["4 · Info pages"]:::browser
  B2 -- "create" --> B5["5 · Request sender"]:::browser
  B3 -- "read, save, delete" --> B5
  B5 -- "/api/…" --> B6["6 · Server gate"]:::server
  B6 -- "create" --> B7["7 · Create event"]:::server
  B6 -- "read" --> B8["8 · Read event"]:::server
  B6 -- "save" --> B9["9 · Save answer"]:::server
  B6 -- "delete" --> B10["10 · Delete answer"]:::server
  B7 -- "writes events, event_windows" --> DB[("Database")]:::db
  B8 -- "reads all four tables" --> DB
  B9 -- "writes responses, availability" --> DB
  B10 -- "deletes from responses, availability" --> DB
```

Boxes 1–5 run in the browser; boxes 6–10 run on the server. Nginx, in front of the server, decides
which addresses reach the app at all (part of box 1) and forwards `/api/…` to box 6.

### Box 1 · Address → page

Code: `infra/nginx/site.conf`, `App/frontend/utils/routes.ts`, `App/frontend/App.tsx`

- **In:** the address a person types or clicks.
- **Decides:**
  1. Nginx, on the server: `/`, `/how-it-works`, `/terms`, `/privacy` and `/e/<id>` (with `<id>`
     shaped like a UUID, in any letter case; a trailing `/` is fine) get the app with status 200.
     `/api/…` is forwarded to box 6. A built file under `/assets/` or an icon is sent as it is; a
     missing built file gets an empty 404. Any other address gets the app with status 404.
  2. In the browser, the same rules pick the page: `/` → box 2, `/e/<id>` → box 3, `/how-it-works`,
     `/terms`, `/privacy` → box 4. Anything else, including `/e/` followed by something that is not
     a UUID, shows "That Page Is a Little Off-Grid." with a Create an Event button, without asking
     the server.
- **Out:** one page on screen, and the browser tab's title. Pages start in English; the language
  picker switches to Chinese, but the choice is forgotten on reload.
- **Database:** nothing.

### Box 2 · Create page

Code: `App/frontend/pages/CreateEventPage.tsx` and the pickers it uses

- **In:** the event name, an optional note, calendar days or days of the week, From and Until, and
  the time zone; then a click on Create Event & Get a Link, or Enter in the name field.
- **Already ruled out by the form:** a name over 100 characters, a note over 1000, a day before
  today, more than 31 days, hours not on the half hour.
- **Decides:**
  1. Name empty or only spaces → X1.
  2. No day picked → X2.
  3. End not after start → X3.
  4. Otherwise it sends the event to box 5 and shows "Creating your event…" with Create disabled.
- **Out:** the request `POST /api/events` with
  `{ title, description, timezone, schedule_mode, dates, weekdays, startTime, endTime }`. If it is
  accepted, the browser opens `/e/<new id>`. Otherwise the page shows the message from box 5 and
  Create works again; the form is kept.
- **Database:** nothing directly; box 7 does the writing (DB1).

### Box 3 · Event page

Code: `App/frontend/pages/EventPage.tsx`, `App/frontend/utils/use-event-response.ts`,
`App/frontend/utils/use-event-sync.ts`, and the grid, responder list and share dialog

- **In:** the event id from the address; then the person's typing and clicking: their name, marking
  blocks (click or drag), Save Availability, Edit &lt;name&gt;, Delete &lt;name&gt;, the time zone
  picker, Your Availability / Group Availability, hovering a group block, Highlight Everyone's Free
  Times, and Share Event.
- **Decides:**
  1. **Opening:** asks box 8 for the event and shows "Finding your shared time…". No such event →
     the "This event could not be found." page (X12). Any other failure → "We Couldn't Open That
     Event." with the message and a Back to Home button. Otherwise the event is shown.
  2. **While open:** asks box 8 again every 10 seconds and whenever the tab comes back into view.
     Unsaved marks in the form are kept. If the event is gone → the not-found page. Other failures
     are ignored until the next try.
  3. **Marking blocks** without a name → X4.
  4. **Save Availability** works only with a name, a change since the last save and no unresolved
     conflict (X5). The first save creates a new answer; later saves change it, sending the version
     the page last saw. After a save the page reads the event again. If someone else changed the
     answer in between (X17), saving stays blocked until the person is picked again.
  5. **Edit &lt;name&gt;:** unsaved changes → "Save your changes before switching responses."
     Otherwise it reads the event again and loads that answer into the form.
  6. **Delete &lt;name&gt;:** asks for confirmation (Cancel → X6), then sends the delete with the
     version shown. If the server says the answer is not there, the page reads the event again; if
     the answer is gone, it is shown as deleted (X13). If it changed (X17), the page shows the
     message and reads the event again.
  7. **The time zone picker** only changes how times are shown. A new answer is saved with the zone
     shown; a changed answer keeps the zone it was first saved with.
  8. **Share Event** shows the page's own address; Copy Event Link copies exactly that.
  9. **The group view and highlights** only show what box 8 calculated.
- **Out:** requests to box 5: read the event; save an answer with
  `{ name, timezone, ranges, revision, schedule_revision }`, where `ranges` are the marked blocks as
  UTC `{ start, end }` with touching blocks merged; delete an answer with
  `{ revision, schedule_revision }`. On screen: the grid, the responders and the shared times.
- **Database:** nothing directly; boxes 9 and 10 do the writing (DB2–DB4).

### Box 4 · Info pages

Code: `App/frontend/pages/HowItWorksPage.tsx`, `App/frontend/pages/LegalPage.tsx`

- **In:** the address `/how-it-works`, `/terms` or `/privacy`.
- **Decides:** nothing. The text is part of the page, in English and Chinese.
- **Out:** the page. Terms and Privacy have a contents list and a link to the other one; the contact
  email is a mail link.
- **Database:** nothing. No request is sent.

### Box 5 · Request sender

Code: `App/frontend/api/client.ts`, `App/frontend/api/load-event.ts`,
`App/frontend/api/responses.ts`

- **In:** a request from box 2 or 3: a path, a method and a JSON body.
- **Decides:**
  1. Sends it to `/api` + the path, and waits up to 12 seconds.
  2. No answer in time, or no connection → "We couldn't reach Whenkin. Please check your connection
     and try again." (X19).
  3. An answer that is not Whenkin's JSON, such as Nginx's error page while the server is down →
     "Event saving is not available at this address yet. Please try again once setup is complete."
  4. An error answer → the server's own message, or "Something went wrong. Please try again." if it
     has none.
  5. Otherwise → the data.
- **Out:** the data, or one error with its message and status code. Boxes 2 and 3 show the message;
  box 3 also uses the code (404 means the event or answer is gone, 409 means a conflict).
- **Database:** nothing.

### Box 6 · Server gate

Code: `App/backend/app.ts`, `App/backend/shared/write-limit.ts`, `App/backend/shared/errors.ts`

- **In:** every request to `/api/…`.
- **Decides:**
  1. Every answer gets security headers and is never cached.
  2. Anything other than a read must come from the Whenkin website, judged by its `Origin` header
     (X7), and from an address with at most 30 changes in the last minute (X8). The count is kept in
     this server's memory, for up to 5,000 addresses.
  3. The body must be JSON (X9) and at most 128 KiB; a bigger one gets "This request is too large.
     Please choose fewer dates."
  4. A path that matches no box → "This action could not be found."
  5. Otherwise the request goes to box 7, 8, 9 or 10. When that box refuses with a reason, the gate
     sends the reason. When it fails unexpectedly, for example because the database refused the row,
     the gate sends "Your change could not be saved. Please try again in a moment." (X11, X18). That
     happens even when the request was only a read.
- **Out:** the request passed on, or an answer with a status and `{ error }`.
- **Database:** nothing.

### Box 7 · Create event

Code: `App/backend/api/create-event.ts`, `App/backend/shared/validation.ts`,
`App/backend/shared/time.ts`

- **In:** `{ title, description, timezone, schedule_mode, dates, weekdays, startTime, endTime }`.
- **Decides:**
  1. Turns each day and its hours into exact moments. For calendar days, the hours are read in the
     event's time zone. For days of the week, weekday 1–7 becomes Monday–Sunday of the made-up week
     in January 2000, with the hours as typed.
  2. A time skipped or repeated by a daylight-saving change, an unknown time zone on a dated event,
     or an end after the year 9999 → X10.
  3. Trims spaces from the name and the note, and sorts the days earliest first.
  4. Saves the event and its days in one write. If the database refuses (name empty or over 100,
     note over 1000, end not after start), or a field is missing → X11.
- **Out:** `201 { id }`.
- **Database:** DB1: one `events` row, and one `event_windows` row per day.

### Box 8 · Read event

Code: `App/backend/api/get-event.ts`, `App/backend/shared/event-queries.ts`,
`App/backend/shared/common-ground.ts`

- **In:** an event id.
- **Decides:**
  1. An id that is not a UUID, or no event with it → "This event could not be found." (X12).
  2. Otherwise it reads the event, its days, its answers (least recently saved first) and their free
     times, and works out when everyone is free: the stretches inside the offered times where every
     person who answered is free. Touching stretches are joined. With no answers, there are none.
- **Out:** `200` with the event:
  `id, title, description, timezone, schedule_mode, slot_minutes, schedule_revision, created_at, windows, responses, response_count, candidates`.
  Each response has `id, name, timezone, revision, ranges`; each candidate has `start, end`, the ids
  of everyone free, and an empty `missing` list kept for older pages.
- **Database:** reads all four tables; changes nothing. Boxes 9 and 10 also use its first step to
  find the event.

### Box 9 · Save answer

Code: `App/backend/api/save-response.ts`

- **In:** a new answer, `POST /api/events/<id>/responses` with
  `{ name, timezone, ranges, schedule_revision }`; or a changed one,
  `PUT /api/events/<id>/responses/<answer id>` with the same plus `revision`.
- **Decides,** in this order:
  1. The event exists (box 8's first step) → otherwise X12.
  2. For a change: the answer exists in this event → otherwise X14.
  3. The time zone is known and, for a change, `revision` is a whole number from 1 → otherwise X15.
  4. `schedule_revision` matches the event's → otherwise X16 (never happens today).
  5. `ranges` is a list of `{ start, end }` times → otherwise X15.
  6. In one transaction: locks the event (its `write_revision` goes up by 1) and checks the schedule
     again. For a change, the answer must still be at `revision` → otherwise X17. Then it writes the
     answer and replaces its free times. If the database refuses (name empty or over 60 after
     trimming, a stretch ending before it starts) → X18.
- **Out:** `201 { id, revision: 1 }` for a new answer; `200 { id, revision }` with the new version
  for a change.
- **Database:** DB2 (new answer) or DB3 (changed answer).

### Box 10 · Delete answer

Code: `App/backend/api/delete-response.ts`

- **In:** `DELETE /api/events/<id>/responses/<answer id>` with `{ revision, schedule_revision }`.
- **Decides,** in this order:
  1. The event exists → otherwise X12.
  2. `revision` is a whole number from 1 → otherwise "Please reload this response before deleting
     it." (X15).
  3. `schedule_revision` matches → otherwise X16 (never happens today).
  4. The answer exists in this event → otherwise "This response could not be found. Refresh the
     group and try again." (X13 on the page).
  5. In one transaction: locks the event and deletes the answer only if it is still at `revision` →
     otherwise "This response changed. Review it before deleting." (X17).
- **Out:** `200 { id }`.
- **Database:** DB4: the `responses` row and, with it, its `availability` rows.

## 4. Decisions and known problems

Decided on 2026-12-27:

- **Requests from outside the website are not our concern.** Anything only a request made outside
  the website can trigger is left as it is. That covers wrong input getting "broken, try again in a
  moment" (X11, X18) instead of a reason, and wrong input being stored: an event with no days, more
  than 31 days, a day in the past, the same day twice, weekday 0 or 8, an unknown time zone on a
  weekly event, and free time outside the offered times or off the half-hour grid. The website's own
  checks prevent all of these. If the website itself can trigger one, it is a bug.
- **`events.schedule_revision` stays**, even though it is always 1 and X16 can never happen.
- **Events never expire.** They stay in the database until someone deletes them there; a link to a
  deleted event finds nothing. The Privacy Policy promises at least 12 months.
- **`events.organizer_name` was removed**: the site never asked for it, so it was always empty.

Known problems:

- **X1, missing reminder.** If the event name field is off screen when Create is clicked, the page
  scrolls up to it but shows no reminder and does not put the cursor in it. The organizer sees the
  page jump and is not told why. When the field is already on screen, the reminder works.
