# GHD Enablement Hub schema additions (stable names)

Solution: `GHDEnablementHub`. Prefix `ghdai`. Choice values start at 223790000 in the order listed.
Every table has `ghdai_hubid` (text, alternate key) for idempotent upserts: `PATCH /<set>(ghdai_hubid='...')`.

| Table | Logical name | Entity set |
| --- | --- | --- |
| Hub person | `ghdai_hubperson` | `ghdai_hubpersons` |
| Hub task update | `ghdai_hubtaskupdate` | `ghdai_hubtaskupdates` |
| Hub commitment | `ghdai_hubcommitment` | `ghdai_hubcommitments` |
| Hub project member | `ghdai_hubprojectmember` | `ghdai_hubprojectmembers` |

## Hub person
`ghdai_name` (primary), `ghdai_email`, `ghdai_title`, `ghdai_organisation`, `ghdai_funfacts` (memo, one per line), `ghdai_notes` (memo), `ghdai_talkingpoints` (memo, one per line), `ghdai_aliases` (names separated by "; "), `ghdai_lastinteraction` (date only), `ghdai_isme` (yes/no).
Hub ID convention: `pe-<slug of full name>`, for example `pe-jane-smith`.

## Hub task update
`ghdai_text` (primary, 850), `ghdai_occurredon` (date and time), `ghdai_kind` (Comment, Progress, Closed evidence), `ghdai_source` (App, Transcript automation, Agent).
Lookups: `ghdai_task` -> hub task (cascade delete), `ghdai_sourcerecording` -> hub recording, `ghdai_author` -> hub person.

## Hub commitment
`ghdai_text` (primary, 850), `ghdai_due` (date only), `ghdai_status` (Open, Done, Dropped), `ghdai_direction` (I owe them, They owe me), `ghdai_madeon` (date only), `ghdai_closedat` (date and time), `ghdai_evidence` (memo), `ghdai_source` (App, Transcript automation, Agent).
Lookups: `ghdai_person`, `ghdai_task`, `ghdai_project`, `ghdai_sourcerecording`.

## Hub project member (person's role on a project)
`ghdai_name` (primary, for example "Jane Smith - Example project"), `ghdai_role` (text), `ghdai_notes` (memo).
Lookups: `ghdai_person` (cascade delete), `ghdai_project`.

## Relationships and new columns on existing tables
- Person and Recording attendance, many-to-many: `ghdai_hubperson_hubrecording` (navigation property has the same name; intersect set `ghdai_hubperson_hubrecordingset`).
- Hub task: new lookup `ghdai_ownerperson` -> hub person (the existing text `ghdai_owner` is kept).
- Hub project: new `ghdai_outofscope` (memo, 10,000). `ghdai_description` is memo, raised to 20,000.

## Entra link on Hub person (added 8 December 2026)
- `ghdai_entraobjectid` (text 100): the Microsoft Entra object ID. **This is the reliable link.** Photos are fetched by it (Office 365 Users `UserPhoto_V2`). New people should set it whenever the attendee's Entra ID is known.
- `ghdai_upn` (text 200): user principal name. `ghdai_email` stays as the mail address.
- `ghdai_entramatch` (choice): Linked, Linked manually, Ambiguous, No match, External, Needs review. Never overwrite "Linked manually".
- `ghdai_entramatchnote` (text 1000): why a person isn't linked, and any candidate accounts.
- `ghdai_entramatch` also has **Linked (best guess)** (223790006): linked automatically from meeting context. The note explains why and lists the alternatives. The app lets the user confirm it (which sets "Linked manually") or change it.
