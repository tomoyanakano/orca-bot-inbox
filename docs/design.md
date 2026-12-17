# Design

Each item is a JSON file named for its UUID in a configurable local directory. The CLI writes a temporary file and renames it. The worker never overwrites entries: it writes each change as a separate event under `.state/`, using a unique temporary file and rename. Events are folded in filename order, so simultaneous changes to different fields are preserved; concurrent changes to the same field use the final event in that order. `read` is independent of `status`. The worker watches both directories and notifies open panels; Refresh is available if watching fails.

Inbox is for reading; answers are made in the associated Orca item under Needs you. Decisions created by the CLI require an item number. Existing entries remain readable even if they contain old question or delivery fields, or lack an item number. Opening details marks an entry read; opening a link is separate.

Restore in-panel answering if Orca provides a suitable plugin send API in the future.

The components panel cannot render arbitrary HTML, so local files open in Orca's browser using file URLs. The worker calls `orca tab create` without a shell; files and the CLI are local to the worker host. The state log grows with edits and does not merge concurrent changes to the same field; clocks that move backwards can also affect event ordering. Filesystem watchers depend on the operating system and the worker remaining alive.
