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

For a page, pass only its body with `--body-path body.md` (or a `.html` fragment) instead of `--url`. Inbox decides how the page looks: it wraps the body in a shared template that reads well in light and dark mode, with the title, bot, time and the summary as a "結論と、してほしいこと" box at the top, and writes it to `pages/<YYYYMMDD>-<id prefix>.html` in the inbox directory. Markdown supports headings, lists, tables, links, bold, code and raw `<details>`. `<style>`, `style` attributes, scripts and event handlers in the body are removed, so do not choose colors; the classes `rows`, `ok` and `warn` are available. `--html-path /absolute/path/to/file.html` still opens a complete page as is. The required `--summary` should explain the topic, conclusion, and requested action in 2–3 lines. Decisions require `--item 123`, identifying the Orca item where the reader can answer; other kinds may also include an item. The CLI prints the new ID and a link (see below). `--dir` or `ORCA_INBOX_DIR` overrides `~/.orca/inbox`; set the same directory in Settings → Plugins → Bot Inbox.

### Questions

When a bot needs the reader to decide, pass the questions as JSON with `--questions-path questions.json` instead of writing them in the body:

```json
[
  {
    "id": "range",
    "text": "過去の分は、全期間を自動で取り込むか、期間を選ぶか",
    "options": [
      { "label": "全期間を自動で取り込む", "recommended": true },
      { "label": "接続するときに期間を選ぶ", "description": "最初に一度だけ期間を聞く" }
    ],
    "reason": "手間が少なく、取りこぼしがない"
  }
]
```

`text` and 2–10 `options` with a `label` are required; `id` (letters, digits, `-`, `_`; defaults to the question number), `description`, one `recommended` option and `reason` are optional. Options are lettered A, B, … in order. Questions need `--body-path`: the page shows each question as radio buttons with the recommendation marked but not selected (「選択を外す」 clears a choice), a 質問・備考 box per question, and one for the whole page. Answers are saved in `.state/`. If the entry has `--item`, the plugin finds that item's bot chat with `orca bot item show` and sends the answer there with `orca agent send`, as a message like:

```text
Bot Inbox で「<title>」に答えました（項目 #123、Inbox ID <id>）。

問い 1. 過去の分は、全期間を自動で取り込むか、期間を選ぶか
答え: B: 接続するときに期間を選ぶ
質問・備考: 1 年分で

全体の質問・備考: 急ぎません
```

If sending fails, the page says so (the panel row too) and sending again retries. Without `--item` the answer is only saved. A decision page without questions shows 「項目で答える（#123）」 instead.

### Links for Orca items

The CLI prints three lines: the new ID, a link to the entry, and a Markdown line to paste into an Orca item comment or Needs you card, where it can be pressed:

```text
9dbeb18c-…
http://127.0.0.1:47615/items/9dbeb18c-…?token=1fd8…
[Bot Inbox で「<title>」を開く](http://127.0.0.1:47615/items/9dbeb18c-…?token=1fd8…)
```

```sh
out=$(node bin/inbox-add.mjs --bot ExampleBot --kind decision --title '修復の手順' --summary '…' --item 123 --body-path body.md --questions-path questions.json)
orca bot item set 123 --status needs-you --comment "Inbox のページで A・B・C から選んでください: $(printf '%s\n' "$out" | sed -n 3p)" --ask '修復の手順はどれで進めますか?'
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

`--replace` rewrites an existing page at the same ID and link, and prints the same three lines. It needs the new body (`--body-path`, or `--html-path` for a complete page) and the `--bot` that created the entry. `--title`, `--summary`, `--item` and the questions keep their old values unless given; the kind cannot change. The page becomes unread, shows its new 版 and returns to the list, even if it was Done.

An answer already given stays when the questions stay. Passing `--questions-path` asks again: the old answer is cleared, and a tab still showing an older version cannot answer until it is reopened. Entries added with `--url` cannot be replaced, and an entry with questions cannot take `--html-path`. An entry first added with `--html-path` had a `file://` link; replacing it prints a new served link, which stays the same from then on. Living pages are updated with their `--key` instead.

### Living pages

A page people keep coming back to (a morning board, a waiting list) is a Living page: one entry whose content each run replaces, at the same ID and link.

```sh
node bin/inbox-add.mjs --bot Work --kind living --key work-morning --title '朝のまとめ' --summary '今日の判断待ちは 3 件です。' --body-path board.md --automation b2be4103-df0c-46e5-ad2c-6d8e3c0a1b85
```

`--key` (lowercase letters, digits, `-`) names the page; its ID is `living-<key>`. The first call creates it and later calls with the same key replace its body, title and summary, so a bot run in a new chat needs no stored ID. Only the bot that created it can update it. Living pages need `--body-path`, or `--html-path` for a complete page that brings its own styles (UTF-8; each version is copied into `pages/` and served as is, so the source may be overwritten by its next run; 最終更新 and 版 then show only in the panel). They take no questions; ask in a decision page and link it. `--automation <id>` names the Orca automation that refreshes it (full ID from `orca automations list`); without one, `--stale-after <hours>` sets when it counts as old. The page shows 持ち主, 最終更新 and 版, and each new version is unread again.

The panel pins Living pages above the list with their last update. A page is marked 古い when its automation ran more than an hour ago without updating it, is more than two hours past its next run, is disabled or is gone, or (without an automation) when it is older than `--stale-after`. 片付ける takes it out of the pinned list; later updates are still stored but do not bring it back.

## Use

Open Bot Inbox in the right sidebar. Each row shows the first two summary lines; pressing the title opens the link or page in Orca's browser and marks the entry read. Done on the row marks it finished. Questions are answered in the page. Finished pages leave the list by rule and stay under the 過去 filter: Done at once, answered and delivered decisions after a day, read reports and designs three days after reading, and pages never read after 14 days. Unanswered questions and undelivered answers stay.

Links and local HTML open in Orca's browser. HTML files may contain active content, so open files only from sources you trust. See [design](docs/design.md) for limitations.

## Development

```sh
orca plugin validate . --json
orca plugin check . --json
node --test test/*.test.mjs
```

The plugin runs a trusted Node worker with the user's filesystem and process permissions. Install only code you trust; the worker can read local HTML and run `orca` commands. No remote repository has to be configured for local development.
