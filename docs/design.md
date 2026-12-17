# Design

Each item is a JSON file named for its UUID in a configurable local directory. The CLI creates a new file exclusively; the worker replaces an item using a temporary file and rename. `read` is independent of `status`: a decision can be read and still open. Answers are keyed by question index. The panel refresh button reloads files written by other processes.

The worker calls the Orca CLI without a shell. A link opens with `orca tab create`; answers use `orca orchestration send --to bot:<name> --type handoff`, adding `--item` when present so the message reaches the item's owning chat. This is preferable to `orca bot item comment`, which requires the originating bot chat. Answers are saved before delivery, and delivery failures remain visible for retry. A successful CLI call means Orca accepted the message, not that a bot read it.

The components panel cannot render arbitrary HTML. The current implementation displays the HTML source as text, so rich HTML viewing is not complete. Files and the CLI are local to the worker host. There is no cross-process locking: simultaneous writes to one item can overwrite each other. No automatic filesystem watcher is used.
