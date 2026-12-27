# How Whenkin works

Whenkin is a database plus the decisions that change it. This page shows both: every table and what
it is for, then one graph of everything a person can do and where each path ends. A path ends either
in a **change to the database** (green) or in **nothing changed** (red), with what the person sees.

It describes what the app does **today**, read from the code. Each ending has a label (`X1`, `DB1`,
…); the test that proves it carries the same label. Section 3 lists what has been decided about odd
behaviour, and the known problems.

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
  event_retention_config {
    bool singleton
    int months
  }
```

All times are stored as exact moments in UTC.

### `events`: one row per event an organizer created

Created once and never changed afterwards, except `write_revision`. Never deleted, even after it
expires.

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
| `created_at`        | When the event was created. The event expires a fixed number of months after this (see `event_retention_config`).                                               |                                                                                |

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

### `event_retention_config`: how long events last

Exactly one row for the whole site. The site has no screen for it; it is changed in the database.

| Column      | What it is for                                                                                                                              | Rules                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `singleton` | Always `true`; it only makes a second row impossible.                                                                                       |                          |
| `months`    | How many months after creation an event expires. After that, every request for the event is refused as expired, but the event stays stored. | 1–1200; 12 to begin with |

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
  c1 -- yes --> c2{"Server ready? (asked when the page opened)"}
  c2 -- no --> X2["X2 · Create is disabled; notice says the server can't be reached or is still being set up"]:::nothing
  c2 -- yes --> c3{"At least one day picked?"}
  c3 -- no --> X3["X3 · Choose at least one date on the calendar / day of the week"]:::nothing
  c3 -- yes --> c4{"End later than start?"}
  c4 -- no --> X4["X4 · Choose an end time after the start time"]:::nothing
  c4 -- yes --> gate

  %% Save: the page checks first
  save --> s1{"Name typed?"}
  s1 -- no --> X5["X5 · Enter your name before editing availability"]:::nothing
  s1 -- yes --> s2{"Anything changed since the last save, and no unresolved conflict?"}
  s2 -- no --> X6["X6 · Save is disabled"]:::nothing
  s2 -- yes --> gate

  %% Delete: the page asks first
  delete --> d1{"Confirms Delete in the popup?"}
  d1 -- "no, Cancel" --> X7["X7 · Popup closes"]:::nothing
  d1 -- yes --> gate

  %% Every change: the same three server checks
  gate{"Server: sent from the Whenkin website?"}
  gate -- no --> X8["X8 · Please make changes from the Whenkin website"]:::nothing
  gate -- yes --> rate{"30 changes or fewer this minute from this address?"}
  rate -- no --> X9["X9 · Too many changes at once. Please wait a minute and try again"]:::nothing
  rate -- yes --> read{"Readable?"}
  read -- no --> X10["X10 · The information could not be read. Please try again"]:::nothing
  read -- "yes, a new event" --> e1
  read -- "yes, an answer or a delete" --> a1

  %% Server: new event
  e1{"Every day and hour is a real moment in that time zone?"}
  e1 -- "no: skipped or repeated by daylight saving, unknown time zone, past year 9999" --> X11["X11 · A chosen time is invalid or repeats during a daylight saving change (past 9999: Choose times within the supported year range)"]:::nothing
  e1 -- yes --> e2{"Database accepts it?"}
  e2 -- "no: name empty or too long, note too long, end not after start" --> X12["X12 · Broken: Your change could not be saved. Please try again in a moment"]:::nothing
  e2 -- yes --> DB1["DB1 · events: +1 row · event_windows: +1 row per day · the page opens /e/&lt;id&gt;"]:::change

  %% Server: answers and deletes
  a1{"Event exists and has not expired?"}
  a1 -- "no such event" --> X13["X13 · This event could not be found. It may have expired"]:::nothing
  a1 -- expired --> X14["X14 · Page switches to: This event link has expired"]:::nothing
  a1 -- yes --> a2{"Changing or deleting an existing answer: does it exist in this event?"}
  a2 -- "no, delete" --> X15["X15 · Page reloads; if the answer is gone, it is shown as deleted"]:::nothing
  a2 -- "no, save" --> X16["X16 · This response could not be found. Refresh the group and try again"]:::nothing
  a2 -- "yes, or a new answer" --> a3{"Time zone known? Version sent for a change or delete? Free times readable?"}
  a3 -- no --> X17["X17 · Please choose a valid time zone / Please reload this response / The information could not be read"]:::nothing
  a3 -- yes --> a4{"Same schedule version as the event? (always 1)"}
  a4 -- no --> X18["X18 · The event schedule changed. Reload before saving your changes"]:::nothing
  a4 -- yes --> a5{"Changing or deleting: answer still at the version the page started from?"}
  a5 -- "no, someone else changed it" --> X19["X19 · This response changed: select the person again before saving, or review it before deleting · saving blocked until they do"]:::nothing
  a5 -- "yes, or a new answer" --> a6{"Database accepts it?"}
  a6 -- "no: name empty or too long, a stretch ending before it starts" --> X20["X20 · Broken: Your change could not be saved. Please try again in a moment"]:::nothing
  a6 -- "yes, new answer" --> DB2["DB2 · responses: +1 row, revision 1 · availability: +1 row per free stretch · events.write_revision +1"]:::change
  a6 -- "yes, changed answer" --> DB3["DB3 · responses: name replaced, revision +1, updated_at now · availability: all of this person's rows replaced · events.write_revision +1"]:::change
  a6 -- "yes, delete" --> DB4["DB4 · responses: −1 row · availability: that person's rows removed · events.write_revision +1"]:::change
```

One more ending applies to every request: **X21 · no answer from the server within 12 seconds**. The
page says "We couldn't reach Whenkin. Please check your connection and try again", keeps what was
typed, and nothing is changed.

### What only reads

These never change the database:

- **Opening an event link** shows the event, its answers and the times when everyone is free. A link
  to no event shows "could not be found"; an expired one shows "This event link has expired". While
  open, the page reloads the event every 10 seconds and whenever the window comes back into focus.
- **Edit &lt;name&gt;** loads that person's answer into the form. If the form has unsaved changes,
  it refuses: "Save your changes before switching responses."
- **The home page** asks whether the server is ready (this decides X2) and how long events last.
- **The time zone and language pickers, Share Event and the group view** only change what this
  browser shows.

## 3. Decisions and known problems

Decided on 2026-12-27:

- **Requests from outside the website are not our concern.** Anything only a request made outside
  the website can trigger is left as it is. That covers wrong input getting "broken, try again in a
  moment" (X12, X20) instead of a reason, and wrong input being stored: an event with no days, more
  than 31 days, a day in the past, the same day twice, weekday 0 or 8, an unknown time zone on a
  weekly event, and free time outside the offered times or off the half-hour grid. The website's own
  checks prevent all of these. If the website itself can trigger one, it is a bug.
- **`events.schedule_revision` stays**, even though it is always 1 and X18 can never happen.
- **Expired events are not deleted.** They stay in the database; every request for them is refused.
- **`events.organizer_name` was removed**: the site never asked for it, so it was always empty.

Known problems:

- **X1, missing reminder.** If the event name field is off screen when Create is clicked, the page
  scrolls up to it but shows no reminder and does not put the cursor in it. The organizer sees the
  page jump and is not told why. When the field is already on screen, the reminder works.
