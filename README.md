# Bot Inbox

A local Orca sidebar inbox for bot reports, designs, and decisions. Licensed under MIT.

## Add an item

Node.js and the `orca` CLI must be available on the plugin worker's machine.

```sh
node bin/inbox-add.mjs --bot ExampleBot --kind report --title 'Research' --summary 'Research findings.
The recommended approach is ready.
Please review the report.' --url 'https://example.com/report'
node bin/inbox-add.mjs --bot ExampleBot --kind decision --title 'Choose a direction' --summary 'Two designs are ready.
Option A is recommended.
Please choose an option.' --url 'https://example.com/design' --item 123
```

For a page, pass only its body with `--body-path body.md` (or a `.html` fragment) instead of `--url`. Inbox decides how the page looks: it wraps the body in a shared template that reads well in light and dark mode, with the title, bot, time and the summary as a "Conclusion and request" box at the top, and writes it to `pages/<YYYYMMDD>-<id prefix>.html` in the inbox directory. Markdown supports headings, lists, tables, links, bold, code and raw `<details>`. `<style>`, `style` attributes, scripts and event handlers in the body are removed, so do not choose colors; the classes `rows`, `ok` and `warn` are available. `--html-path /absolute/path/to/file.html` still opens a complete page as is. The required `--summary` should explain the topic, conclusion, and requested action in 2–3 lines. Decisions require `--item 123`, identifying the Orca item where the reader can answer; other kinds may also include an item. The CLI prints the new ID and a link (see below). `--dir` or `ORCA_INBOX_DIR` overrides `~/.orca/inbox`; set the same directory in Settings → Plugins → Bot Inbox.

### Questions

When a bot needs the reader to decide, pass the questions as JSON with `--questions-path questions.json` instead of writing them in the body:

```json
[
  {
    "id": "range",
    "text": "Import all past data, or choose a period?",
    "options": [
      { "label": "Import everything automatically", "recommended": true },
      { "label": "Choose a period when connecting", "description": "Asked once, at the start" }
    ],
    "reason": "Less work, and nothing is missed"
  }
]
```

`text` and 2–10 `options` with a `label` are required; `id` (letters, digits, `-`, `_`; defaults to the question number), `description`, one `recommended` option and `reason` are optional. Options are lettered A, B, … in order. Questions need `--body-path`: the page shows each question as radio buttons with the recommendation marked but not selected ("Clear choice" clears it), a "Questions or notes" box per question, and one whole-page "Questions or notes" box with a single submit button at the bottom.

In a Markdown `--body-path`, putting `{{question:<id>}}` on its own line places that question right underneath the section it belongs to. Any question not placed in the body (including pages with no markers) appears after the body in JSON order. The "Conclusion and request" box notes how many decisions there are so the reader answers while reading through the page. Next to the submit button, unanswered questions are listed as links that jump to them (without blocking submission). Markers inside fenced code blocks are left untouched; an unknown or duplicate marker fails `inbox-add.mjs` (and `--replace`) without creating or updating the page.

Answers are saved in `.state/`. If the entry has `--item`, the plugin finds that item's bot chat with `orca bot item show` and sends the answer there with `orca agent send`, as a message like:

```text
Answered "<title>" in Bot Inbox (item #123, Inbox ID <id>).

Question 1. Import all past data, or choose a period?
Answer: B: Choose a period when connecting
Questions or notes: One year is enough

Questions or notes on the whole page: No hurry
```

If sending fails, the page says so (the panel row too) and sending again retries. Without `--item` the answer is only saved. A decision page without questions shows "Answer on the item (#123)" instead.

### Links for Orca items

The CLI prints three lines: the new ID, a link to the entry, and a Markdown line to paste into an Orca item comment or Needs you card, where it can be pressed:

```text
9dbeb18c-…
http://127.0.0.1:47615/items/9dbeb18c-…?token=1fd8…
[Open "<title>" in Bot Inbox](http://127.0.0.1:47615/items/9dbeb18c-…?token=1fd8…)
```

```sh
out=$(node bin/inbox-add.mjs --bot ExampleBot --kind decision --title 'Repair steps' --summary '…' --item 123 --body-path body.md --questions-path questions.json)
orca bot item set 123 --status needs-you --comment "Choose A, B or C on the Inbox page: $(printf '%s\n' "$out" | sed -n 3p)" --ask 'Which repair steps should we take?'
```

Pages from `--body-path` are served by the plugin on `127.0.0.1:47615` with a token kept in the entry, so the link keeps working after Orca restarts while the plugin is enabled. The plugin shows an "Inbox" status bar item; while it has one, Orca keeps the worker, and so the page server, running instead of stopping it when idle. For `--url` the link is that URL; for `--html-path` it is a `file://` URL.

Each `<id>.json` contains `id`, `bot`, `kind`, `title`, `summary`, ISO `createdAt`, a URL or HTML path, optional numeric `item`, optional `questions`, `linkToken` for pages, `status`, and `read`; Living entries also have `updatedAt` and optional `automation` and `staleAfterHours`; answers and their delivery are folded in from `.state/` as `answer`, `answeredAt` and `delivery`. Older entries without a summary remain readable. Updates are stored as immutable events in `.state/`; keep both together when backing up the inbox.

### Read an entry and its answer

Answers live in `.state/`, not in `<id>.json`, so do not read that file to see whether an entry was answered. Use:

```sh
node bin/inbox-read.mjs <id>          # title, status, version and the answer as text
node bin/inbox-read.mjs <id> --json   # every field, with .state/ folded in
```

`answer` is absent from the JSON until the reader answers. An unknown or invalid ID prints an error and exits with 1. `--dir` and `ORCA_INBOX_DIR` work as in `inbox-add.mjs`.

### Replace a page

```sh
node bin/inbox-add.mjs --replace <id> --bot ExampleBot --body-path body.md
```

`--replace` rewrites an existing page at the same ID and link, and prints the same three lines. It needs the new body (`--body-path`, or `--html-path` for a complete page) and the `--bot` that created the entry. `--title`, `--summary`, `--item` and the questions keep their old values unless given; the kind cannot change. The page becomes unread, shows its new version and returns to the list, even if it was Done.

An answer already given stays when the questions stay. Passing `--questions-path` asks again: the old answer is cleared, and a tab still showing an older version cannot answer until it is reopened. Entries added with `--url` cannot be replaced, and an entry with questions cannot take `--html-path`. An entry first added with `--html-path` had a `file://` link; replacing it prints a new served link, which stays the same from then on. Living pages are updated with their `--key` instead.

### Living pages

A page people keep coming back to (a morning board, a waiting list) is a Living page: one entry whose content each run replaces, at the same ID and link.

```sh
node bin/inbox-add.mjs --bot Work --kind living --key work-morning --title 'Morning board' --summary 'Three decisions are waiting today.' --body-path board.md --automation b2be4103-df0c-46e5-ad2c-6d8e3c0a1b85
```

`--key` (lowercase letters, digits, `-`) names the page; its ID is `living-<key>`. The first call creates it and later calls with the same key replace its body, title and summary, so a bot run in a new chat needs no stored ID. Only the bot that created it can update it. Living pages need `--body-path`, or `--html-path` for a complete page that brings its own styles (UTF-8; each version is copied into `pages/` and served as is, so the source may be overwritten by its next run; the last update then shows only in the panel). They take no questions; ask in a decision page and link it. `--automation <id>` names the Orca automation that refreshes it (full ID from `orca automations list`); without one, `--stale-after <hours>` sets when it counts as old. The page shows its owner, last update and version, and each new version is unread again.

The panel pins Living pages above the list with their last update. A page is marked Outdated when its automation ran more than an hour ago without updating it, is more than two hours past its next run, is disabled or is gone, or (without an automation) when it is older than `--stale-after`. Put away takes it out of the pinned list; later updates are still stored but do not bring it back.

## Use

Open Bot Inbox in the right sidebar. Each row shows the first two summary lines; pressing the title opens the link or page in Orca's browser and marks the entry read. Done on the row marks it finished. Questions are answered in the page. Finished pages leave the list by rule and stay under the Past filter: Done at once, answered and delivered decisions after a day, read reports and designs three days after reading, and pages never read after 14 days. Unanswered questions and undelivered answers stay.

Links and local HTML open in Orca's browser. HTML files may contain active content, so open files only from sources you trust. See [design](docs/design.md) for limitations.

## Language

The panel, pages, messages to bots, and command output are available in English and Japanese (日本語). Choose one in Settings → Plugins → Bot Inbox → Language. The default follows the operating system: Japanese when it is the first OS language, English otherwise.

- The plugin copies the choice to `.language` in the inbox directory, because the commands cannot read Orca's settings. Commands that write to another directory follow the operating system.
- A page keeps the language it was created in; the next update of a Living page, or `--replace`, uses the current one. An answer is sent to the bot in the language of its page.
- Titles, summaries, bodies, questions and options are shown as the bot wrote them. Error details from Orca, Node.js or the operating system are shown as they come. The plugin's entry in Orca's Settings and its log are in English.
- Bots should read answers with `inbox-read.mjs <id> --json`, which is the same in every language.

## Development

```sh
orca plugin validate . --json
orca plugin check . --json
node --test test/*.test.mjs
```

The plugin runs a trusted Node worker with the user's filesystem and process permissions. Install only code you trust; the worker can read local HTML and run `orca` commands. No remote repository has to be configured for local development.
