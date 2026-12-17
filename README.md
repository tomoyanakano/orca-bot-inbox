# Bot Inbox

A local Orca sidebar inbox for bot reports, designs, and decisions. Source: https://github.com/tomoyanakano/orca-bot-inbox. Licensed under MIT.

## Add an item

Node.js and Orca's `orca` CLI must be available on the machine running the plugin worker. From this repository:

```sh
node bin/inbox-add.mjs --bot ExampleBot --kind report --title 'Research' --url 'https://example.com/report'
node bin/inbox-add.mjs --bot ExampleBot --kind decision --title 'Choose a direction' --url 'https://example.com/design' --questions '[{"ask":"Which?","options":["A","B"],"recommended":"A"}]'
```

Use `--html-path /absolute/path/to/file.html` instead of `--url`, and optionally `--item 123` to route replies to an Orca item. The CLI prints the new ID. `--dir` or `ORCA_INBOX_DIR` overrides the default `~/.orca/inbox`; set the same directory in Settings → Plugins → Bot Inbox. The bot name is supplied per item and must match an Orca bot.

Each `<id>.json` contains `id`, `bot`, `kind`, `title`, ISO `createdAt`, exactly one of `url` and `htmlPath`, optional numeric `item`, optional decision `questions` (`ask`, `options`, `recommended`), `status` (`open`, `answered`, `done`), `read`, and `answers` keyed by question index. Updates are stored separately as immutable JSON events in `.state/`; read the combined view through the panel. `delivery` records the result of the last send. Keep the entry and `.state/` together when backing up the inbox.

## Use

Install the local folder through Orca's plugin settings, inspect the requested trusted-worker and settings access, and enable only after approval. Open Bot Inbox in the right sidebar; filesystem changes refresh the list while the worker is running. Select a decision's answers, then press Send answers to bot. The worker sends an Orca handoff to that bot and routes it to the item when supplied. A failed delivery is shown and can be retried; a successful delivery is not a read receipt. Mark read and Done are separate actions.

Links and local HTML open in Orca's browser. HTML files may contain active content, so open files only from sources you trust. The browser and delivery require a running Orca desktop. See [design](docs/design.md) for limitations.

## Development

```sh
orca plugin validate . --json
orca plugin check . --json
node --test test/*.test.mjs
```

The plugin runs a trusted Node worker with the user's filesystem and process permissions. Install only code you trust; the worker can read local HTML and run `orca` commands. No remote repository has to be configured for local development.
