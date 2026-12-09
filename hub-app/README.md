# GHD Enablement Hub (Power Apps code app)

A Power Apps code app over the enablement hub data in Dataverse. It replaces the original single-page hub with six screens:

- **Home (Brain):** open high-priority tasks, unanswered questions, suggested projects to approve and recent recordings.
- **Projects:** cards filtered by status and kind. Each project page has an updates timeline and tabs for tasks, questions, insights and recordings.
- **Tasks:** an Open and Done board, filtered by owner, project, priority and due date, linked to the source and closing recordings.
- **Questions:** an inbox with inline answer and reopen.
- **Insights:** search, filter by theme and match confidence, and group by project.
- **Recordings:** a list with kind, date and participants, plus a detail page with the summary and everything extracted from it.
- **People:** everyone from the recordings, with fun facts, commitments, project roles, shared meetings and talking points for the next chat.
- **Brain (home):** a daily review (due work, stale questions, resurfaced insights, people to reconnect with), a graph of projects and people with backlinks, and an activity heatmap with a day journal. See the second-brain comparison for the reasoning.
- **Profile pictures:** people are linked to Microsoft Entra by object ID, and photos come from the Office 365 Users connector, cached for the browser session, falling back to initials. Unlinked people get a directory picker on their page.
- **Agent:** a chat with the Hub Brain Copilot Studio agent (`ghdai_hubBrain`) through the Copilot Studio connector, with suggested prompts. If the agent isn't published or a DLP policy blocks the connector, the tab shows an explanation instead of an error.

Inline editing: click any project name, description, out of scope, task, question, answer, insight, theme list, person detail or commitment to edit it (Enter or click away saves, Esc cancels; Ctrl+Enter in multi-line fields). Edits are optimistic and roll back if the save fails; `ghdai_hubid` is never changed. Also: approve or dismiss suggested projects, answer or reopen questions, add tasks, comment on tasks, close or reopen them, and keep people's fun facts, notes, talking points, commitments and project roles. Dismissing a project sets its status to archived; it can be restored.

## Dataverse

Everything lives in the `GHDEnablementHub` solution (publisher `GHDAIEnablement`, prefix `ghdai`).

| Table | Logical name | Notes |
| --- | --- | --- |
| Hub project | `ghdai_hubproject` | Status: active, suggested, archived |
| Hub recording | `ghdai_hubrecording` | Many-to-many with projects (`ghdai_hubrecording_hubproject`) |
| Hub project update | `ghdai_hubprojectupdate` | Lookups to project and recording |
| Hub task | `ghdai_hubtask` | Lookups to project and to source, closing and last-seen recordings |
| Hub question | `ghdai_hubquestion` | Lookups to project and source recording |
| Hub insight | `ghdai_hubinsight` | Lookups to project and source recording |
| Hub person | `ghdai_hubperson` | Many-to-many with recordings (`ghdai_hubperson_hubrecording`) for attendance |
| Hub task update | `ghdai_hubtaskupdate` | Comments, progress and closing evidence on a task |
| Hub commitment | `ghdai_hubcommitment` | Promises to or from a person, optionally tied to a task or project |
| Hub project member | `ghdai_hubprojectmember` | A person's role on a project |

The full column list for the newer tables, which the transcript automation and agent write to, is in `dataverse/SCHEMA.md`.

Each table has a `ghdai_hubid` column with an alternate key, so re-running the import updates rows rather than duplicating them. `related_json` is stored as plain text in `ghdai_relatedjson`.

The tables are prefixed "Hub" because `ghdai_project` already exists in the environment.

### Recreate the schema and load the export

The scripts in `dataverse/` use the Web API. They need Python 3.12 with `requests` and `msal[broker]`, and sign in through the Windows account broker.

```powershell
$env:DATAVERSE_URL = "https://<org>.crm3.dynamics.com"
$env:TENANT_ID = "<tenant-id>"
$env:DATAVERSE_UPN = "<you@ghd.com>"
$env:HUB_CSV_DIR = "<path to the export>\csv"
$env:HUB_ME_NAME = "<your full name>"
cd dataverse
python sol.py      # the GHDEnablementHub solution
python schema.py   # tables, columns and global choices
python rels.py     # lookups, the many-to-many and Hub ID keys
python pub.py      # publish and wait for the keys to become active
python load.py     # upsert the CSVs in order, then link recordings to projects
python schema2.py  # people, task updates, commitments, project members
python rels2.py    # their lookups, attendance and keys
python pub2.py     # publish and wait for keys
python seed_people.py  # people and attendance from participants, task owners, closing evidence
python schema3.py  # Entra link columns on Hub person
python entra_match.py  # link people to Entra by email or exact name; writes entra_review.json
python link_plan.py   # dry run: exact and best-guess links for connected people (writes plan.json)
python link_apply.py  # apply plan.json (never touches Linked manually)
python link_exact_all.py  # exact-only links for everyone else
python merge_people.py # merge rows that resolve to the same Entra profile
```

Do not commit the export CSVs: the data is GHD Internal.

## Build and deploy

```powershell
copy power.config.example.json power.config.json   # then set environmentId
npm install
npm run build
npx --no-install pa app push --solution-id <GHDEnablementHub solution ID>
```

On the GHD network, Node needs the Windows certificate store, so set `NODE_OPTIONS=--use-system-ca` first. `@rollup/rollup-win32-x64-msvc` is pinned in `optionalDependencies` because npm sometimes installs only the gnu build on Windows.

