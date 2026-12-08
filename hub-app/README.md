# GHD Enablement Hub (Power Apps code app)

A Power Apps code app over the enablement hub data in Dataverse. It replaces the original single-page hub with six screens:

- **Home (Brain):** open high-priority tasks, unanswered questions, suggested projects to approve and recent recordings.
- **Projects:** cards filtered by status and kind. Each project page has an updates timeline and tabs for tasks, questions, insights and recordings.
- **Tasks:** an Open and Done board, filtered by owner, project, priority and due date, linked to the source and closing recordings.
- **Questions:** an inbox with inline answer and reopen.
- **Insights:** search, filter by theme and match confidence, and group by project.
- **Recordings:** a list with kind, date and participants, plus a detail page with the summary and everything extracted from it.

Edits are deliberately light: approve or dismiss suggested projects, answer or reopen questions, and close or reopen tasks. Everything else is read-only. Dismissing a project sets its status to archived; it can be restored.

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

Each table has a `ghdai_hubid` column with an alternate key, so re-running the import updates rows rather than duplicating them. `related_json` is stored as plain text in `ghdai_relatedjson`.

The tables are prefixed "Hub" because `ghdai_project` already exists in the environment.

### Recreate the schema and load the export

The scripts in `dataverse/` use the Web API. They need Python 3.12 with `requests` and `msal[broker]`, and sign in through the Windows account broker.

```powershell
$env:DATAVERSE_URL = "https://<org>.crm3.dynamics.com"
$env:TENANT_ID = "<tenant-id>"
$env:DATAVERSE_UPN = "<you@ghd.com>"
$env:HUB_CSV_DIR = "<path to the export>\csv"
cd dataverse
python sol.py      # the GHDEnablementHub solution
python schema.py   # tables, columns and global choices
python rels.py     # lookups, the many-to-many and Hub ID keys
python pub.py      # publish and wait for the keys to become active
python load.py     # upsert the CSVs in order, then link recordings to projects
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

