# Hub Brain (Copilot Studio agent)

Reasoning agent for the GHD Enablement Hub. It reads every hub table, closes and creates tasks, logs task updates, ranks work and pulls workspace context from Work IQ.

| Item | Value |
| --- | --- |
| Display name | Hub Brain |
| Schema name | `ghdai_hubBrain` |
| Bot ID | `<bot-id>` (run `pac copilot list`) |
| Environment | The hub Dataverse environment (`<environment-id>`, `https://<org>.crm3.dynamics.com/`) |
| Solution | `GHDEnablementHub` (publisher `GHDAIEnablement`, prefix `ghdai`) |
| Authentication | Microsoft Entra ID (integrated), channels Teams and Microsoft 365 Copilot |

## Tools

| Tool | Connector and operation | Purpose |
| --- | --- | --- |
| Hub data (Dataverse) | Dataverse MCP server (`shared_commondataserviceforapps` / `InvokeMCP`) | Read-only: list, describe and query any `ghdai_hub*` table |
| Close hub task | Dataverse `UpdateRecord` on `ghdai_hubtasks` | Sets Done, closed at, closed by Manual, closing evidence |
| Add hub task update | Dataverse `CreateRecord` on `ghdai_hubtaskupdates` | Comment, Progress or Closed evidence, always `ghdai_source` = Agent |
| Create hub task | Dataverse `CreateRecord` on `ghdai_hubtasks` | New open task |
| Update hub task | Dataverse `UpdateRecord` on `ghdai_hubtasks` | Due date, priority, owner, project, text, reopen |
| Work IQ Copilot | Work IQ Copilot MCP (`shared_a365copilotchatmcp` / `mcp_m365copilot`) | Emails, meetings, chats and files |
| Search Outlook email, Get calendar events | Office 365 Outlook `GetEmailsV3`, `GetEventsCalendarViewV3` | Fallback when Work IQ fails |
| List Teams chats, Get Teams chat messages | Microsoft Teams `GetChats`, `GetMessagesFromChat` | Fallback when Work IQ fails |
| Find OneDrive files | OneDrive for Business `FindFilesByPath` | Fallback when Work IQ fails |

All tools use maker credentials (connection mode `Maker`) so the agent works headless from the code app. Connection references are in `connectionreferences.mcs.yml` and in the `GHDEnablementHub` solution.

## Adding a new hub table

Reads need no change: the Dataverse MCP tool can describe and query any table, and the instructions tell the agent to describe unknown `ghdai_hub*` tables. To make answers better, add one line for the table to the `TABLE CATALOGUE` section of `agent.mcs.yml` (logical name, entity set, key columns, choice values). For writes to a new table, copy an action in `actions/` and change `entityName` and the `item` description.

## Editing and deploying

This folder is the source. `pac copilot push` needs a synced workspace, so clone, copy the changes in, and push:

```powershell
pac copilot clone --bot <bot-id> --output-dir $env:TEMP\hubbrain
Copy-Item -Recurse -Force agents\hub-brain\actions, agents\hub-brain\agent.mcs.yml "$env:TEMP\hubbrain\Hub Brain\"
Push-Location "$env:TEMP\hubbrain\Hub Brain"; pac copilot push; Pop-Location
pac copilot publish --bot <bot-id>
```

Required inputs on actions must use `shouldPromptUser: true` or publishing fails. Do not push a workspace with every action removed: Copilot Studio then deletes the connection references.

## Calling it from the code app

Use the Microsoft Copilot Studio connector (`shared_microsoftcopilotstudio`), operation `ExecuteCopilotAsyncV2` ("Execute Agent and wait"):

- `Copilot` (path): `ghdai_hubBrain`
- body: `{ "message": "<user text>" }`
- header `x-ms-conversation-id`: pass the conversation ID from the previous response to keep context across turns
- `environmentId` (optional): `<environment-id>`

The agent must be published first.
