# Apps Script backend

This folder contains the Google Apps Script web app that fronts the Google Sheet "database".

## Files

- `Code.gs` — router, auth, CRUD handlers, Home aggregation.
- `appsscript.json` — manifest (timezone, OAuth scopes, web app config).

## One-time setup

### 1. Create the Google Sheet

Create a new Google Sheet and add these tabs with these exact header rows:

**`users`**
| email | name | role |

Seed two rows for the two allowed accounts (role = `admin` or `user`).

**`leaves`**
| id | person | shift | date | type | notes | created_by | created_at |

`person` ∈ `maid` / `cook`. `shift` ∈ `morning` / `evening` / `both` / `-`. `type` ∈ `leave` / `partial` / `present`.

**`shopping`**
| id | item | qty | status | added_by | added_at | done_by | done_at |

**`calendar`**
| id | title | start | end | all_day | location | notes | created_by | created_at |

**`things`**
| id | label | value | category | updated_by | updated_at |

**`mileage`** — one row per fill-up. Column order matters: it is laid out so five
years of history can be pasted straight in from a column of reserve readings, a
column of litres and a column of comments.

| reserve_odo | litres | fill_odo | comment | filled_on | vehicle | id | created_by | created_at |

| Column | What goes in it | Format |
| --- | --- | --- | --- | --- |
| `reserve_odo` | Odometer when you hit reserve | Whole number, no units, no separators: `18052` |
| `litres` | Litres filled at that fill | Decimal with a dot: `4.60` |
| `fill_odo` | Odometer at the pump | Whole number, or blank |
| `comment` | Free text (fuel brand, work done, …) | Anything, or blank |
| `filled_on` | Date the fill was logged | Leave blank when importing. The app writes `2027-01-02` for new fills |
| `vehicle` | Which vehicle | Blank means the bike. Any other text becomes its own vehicle |
| `id` | Row id, used by the app to delete a row | Leave blank. The script fills it in on first read |
| `created_by`, `created_at` | Who/when the row was written | Leave blank. The script fills them in |

Cells must be numbers, not text: `18052` and `4.60`, not `18,052 km` or `4.60 L`.
A text cell in `reserve_odo` or `litres` is skipped rather than guessed at, so that
row shows no kmpl.

There is deliberately no kmpl column. kmpl is derived as
`(next reserve_odo − this reserve_odo) ÷ litres`, so imported rows and new rows
compute the same way, and the newest row reads as "Running" until the next fill.

**`vehicles`** — optional. One row per vehicle that is not logged at reserve. A
vehicle with no row here, or a blank `method`, is measured at reserve.

| vehicle | method | id |
| --- | --- | --- |
| Jawa | tankful | |

- `vehicle` — the name exactly as it appears in the mileage sheet's `vehicle` column.
- `method` — `reserve` or `tankful`. Anything else reads as `reserve`.
- `id` — leave blank; the script writes it on first read.

`reserve` (the default): kmpl = (next reserve − this reserve) ÷ litres filled at
this fill. The newest fill stays unmeasured until the next one.

`tankful`: kmpl = (this odometer − previous odometer) ÷ litres filled at this
fill, because the tank is full at both ends, so what you put in at the second
fill is what you burned between them. The first fill is the baseline and is
unmeasured.

The Mileage tab has a Method switch per vehicle that writes to this sheet, so it
only has to exist; you don't have to type in it. If the sheet is missing, every
vehicle reads as reserve and the switch is hidden.

#### Importing existing history

1. In the dashboard spreadsheet, add a sheet named exactly `mileage`.
2. Paste this header row into `A1` (tab-separated, one line):

   ```
   reserve_odo	litres	fill_odo	comment	filled_on	vehicle	id	created_by	created_at
   ```

3. Select `A2` and paste your first three columns in order: reached reserve,
   litres, pump odometer. Leave the pump odometer column empty if you didn't
   record it.
4. Select `D2` and paste your comments column.
5. Leave `E2` to `I` empty.
6. Open the Mileage tab. Rows are sorted by odometer, so the order you pasted them
   in doesn't matter. Ids are written on that first read, which is what lets you
   delete a row from the app later.

Drop your old `Mileage (kmpl)` column rather than pasting it: it would land in
`comment`, and the app computes kmpl itself.

#### Deploying the Mileage change

Order matters only in that the frontend degrades clearly if it runs ahead of the
backend — it never writes anything while the backend is stale.

1. Create the `mileage` sheet and paste your history (above), and add an empty
   `vehicles` sheet if you want the per-vehicle method switch.
2. Open https://script.google.com → the home-manager project → replace `Code.gs`
   with the full contents of `apps-script/Code.gs` from this repo.
3. Deploy → Manage deployments → pencil icon → Version: **New version** → Deploy.
   The same `/exec` URL keeps working, so no env change is needed.
4. Deploy the frontend as usual (`npm run deploy`).

If the site is live but step 2–3 isn't done yet, the Mileage tab says the backend
hasn't been updated and disables adding, instead of showing an empty log. If the
script is deployed but the sheet is missing, it says the sheet is missing.

Copy the spreadsheet ID from the URL (`/spreadsheets/d/<SHEET_ID>/edit`).

### 2. Create OAuth Web Client ID

In Google Cloud Console → APIs & Services → Credentials:

- Create OAuth client ID, application type **Web application**.
- Authorized JavaScript origins: `https://<github-username>.github.io` (and `http://localhost:5173` for dev).
- Copy the **Client ID** — you'll need it in two places: the React app (`VITE_GOOGLE_CLIENT_ID`) and the Apps Script `ALLOWED_AUD` property.

### 3. Deploy the Apps Script

Easiest path is the web UI:

1. Open https://script.google.com → New project.
2. Replace the default `Code.gs` with the contents of this folder's `Code.gs`.
3. View → Show project manifest, then paste in `appsscript.json`.
4. Project Settings (gear icon) → Script properties → add:
   - `SHEET_ID` = the spreadsheet ID from step 1.
   - `ALLOWED_AUD` = the OAuth Client ID from step 2.
5. Deploy → New deployment → Type: **Web app**:
   - Execute as: **Me**.
   - Who has access: **Anyone** (auth is enforced inside the script via the ID token check).
6. Copy the `/exec` URL — you'll set it as `VITE_APPS_SCRIPT_URL` in the React app.

You'll be asked to authorize the script the first time (it needs Sheets + UrlFetch).

### Re-deploying

After editing `Code.gs`, click Deploy → Manage deployments → pencil icon → Version: **New version** → Deploy. The same `/exec` URL keeps working.

## Optional: clasp

If you prefer CLI, the project root has a `.clasp.json.example`:

```bash
npm i -g @google/clasp     # one-time
clasp login                # one-time

# Either bind to an existing Apps Script project (recommended, keeps the same /exec URL):
cp .clasp.json.example .clasp.json
# paste the script ID from script.google.com → Project Settings → IDs → Script ID

# …or create a fresh project:
clasp create --type webapp --rootDir apps-script

# From then on:
npm run script:push        # push current apps-script/ to the Head deployment
npm run deploy:script      # push + create a new versioned deployment
```

`.clasp.json` and `.clasprc.json` are gitignored — the script ID is bound to
your Google account.
