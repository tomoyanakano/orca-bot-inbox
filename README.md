# Bot Inbox

A local Orca sidebar inbox for bot reports, designs, and decisions. Licensed under MIT.

## Add an item

Node.js and the `orca` CLI must be available on the plugin worker's machine.

```sh
node bin/inbox-add.mjs --bot ExampleBot --kind report --title 'Research' --url 'https://example.com/report'
node bin/inbox-add.mjs --bot ExampleBot --kind decision --title 'Choose a direction' --url 'https://example.com/design' --item 123
```

Use `--html-path /absolute/path/to/file.html` instead of `--url`. Decisions require `--item 123`, identifying the Orca item where the reader can answer; other kinds may also include an item. The CLI prints the new ID. `--dir` or `ORCA_INBOX_DIR` overrides `~/.orca/inbox`; set the same directory in Settings → Plugins → Bot Inbox.

Each `<id>.json` contains `id`, `bot`, `kind`, `title`, ISO `createdAt`, a URL or HTML path, optional numeric `item`, `status`, and `read`. Updates are stored as immutable events in `.state/`; keep both together when backing up the inbox.

## Use

Open Bot Inbox in the right sidebar to read reports, designs, and decisions. When an item number is shown, answer in that Orca item under Needs you. Opening a detail marks it read; Done is a separate action.

Links and local HTML open in Orca's browser. HTML files may contain active content, so open files only from sources you trust. See [design](docs/design.md) for limitations.

## Development

```sh
orca plugin validate . --json
orca plugin check . --json
node --test test/*.test.mjs
```

The plugin runs a trusted Node worker with the user's filesystem and process permissions. Install only code you trust; the worker can read local HTML and run `orca` commands. No remote repository has to be configured for local development.
