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

For a page, pass only its body with `--body-path body.md` (or a `.html` fragment) instead of `--url`. Inbox decides how the page looks: it wraps the body in a shared template that reads well in light and dark mode, with the title, bot, time and the summary as a "結論と、してほしいこと" box at the top, and writes it to `pages/<YYYYMMDD>-<id prefix>.html` in the inbox directory. Markdown supports headings, lists, tables, links, bold, code and raw `<details>`. `<style>`, `style` attributes, scripts and event handlers in the body are removed, so do not choose colors; the classes `rows`, `ok` and `warn` are available. `--html-path /absolute/path/to/file.html` still opens a complete page as is. The required `--summary` should explain the topic, conclusion, and requested action in 2–3 lines. Decisions require `--item 123`, identifying the Orca item where the reader can answer; other kinds may also include an item. The CLI prints the new ID. `--dir` or `ORCA_INBOX_DIR` overrides `~/.orca/inbox`; set the same directory in Settings → Plugins → Bot Inbox.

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

`text` and 2–10 `options` with a `label` are required; `id` (letters, digits, `-`, `_`; defaults to the question number), `description`, one `recommended` option and `reason` are optional. Options are lettered A, B, … in order. The page (`--body-path`) and the panel show each question as radio buttons with the recommendation marked but not selected, a 質問・備考 box per question, and one for the whole page. Answers are saved in `.state/`. If the entry has `--item`, the plugin finds that item's bot chat with `orca bot item show` and sends the answer there with `orca agent send`, as a message like:

```text
Bot Inbox で「<title>」に答えました（項目 #123、Inbox ID <id>）。

問い 1. 過去の分は、全期間を自動で取り込むか、期間を選ぶか
答え: B: 接続するときに期間を選ぶ
質問・備考: 1 年分で

全体の質問・備考: 急ぎません
```

If sending fails, the page and the panel say so and sending again retries. Without `--item` the answer is only saved.

Each `<id>.json` contains `id`, `bot`, `kind`, `title`, `summary`, ISO `createdAt`, a URL or HTML path, optional numeric `item`, optional `questions`, `status`, and `read`; answers and their delivery are folded in from `.state/` as `answer`, `answeredAt` and `delivery`. Older entries without a summary remain readable. Updates are stored as immutable events in `.state/`; keep both together when backing up the inbox.

## Use

Open Bot Inbox in the right sidebar to read reports, designs, and decisions. Cards show the first summary line; details show the full summary. For decisions with questions, choose and send the answer in the page or the panel; for other decisions, reply in the indicated Orca item under Needs you. Opening a detail marks it read and opens its link or HTML in Orca's browser; Done is a separate action. The Open link or Open HTML button opens it again.

Links and local HTML open in Orca's browser. HTML files may contain active content, so open files only from sources you trust. See [design](docs/design.md) for limitations.

## Development

```sh
orca plugin validate . --json
orca plugin check . --json
node --test test/*.test.mjs
```

The plugin runs a trusted Node worker with the user's filesystem and process permissions. Install only code you trust; the worker can read local HTML and run `orca` commands. No remote repository has to be configured for local development.
