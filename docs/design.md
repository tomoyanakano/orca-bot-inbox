# Design

Each item is a JSON file named for its UUID in a configurable local directory. The CLI writes a temporary file and renames it. The worker never overwrites entries: it writes each change as a separate event under `.state/`, using a unique temporary file and rename. Events are folded in filename order, so simultaneous changes to different fields are preserved; concurrent changes to the same field use the final event in that order. `read` is independent of `status`. The worker watches both directories and notifies open panels; Refresh is available if watching fails.

Inbox is for reading; decisions are answered in the associated Orca item under Needs you. Only decisions show a reply instruction; other item numbers appear as detail metadata. New entries require a 2–3 line summary covering the topic, conclusion and requested action. Cards show its first line and details show all lines. Decisions created by the CLI require an item number. Existing entries remain readable even if they lack a summary or item number, or contain old question or delivery fields. Opening details marks an entry read and immediately requests opening its link or HTML in Orca's browser; the button can open it again. An opening failure is shown in the panel.

Restore in-panel answering if Orca provides a suitable plugin send API in the future.

The components panel cannot render arbitrary HTML, so local files open in Orca's browser using file URLs. The worker calls `orca tab create` without a shell; files and the CLI are local to the worker host. The state log grows with edits and does not merge concurrent changes to the same field; clocks that move backwards can also affect event ordering. Filesystem watchers depend on the operating system and the worker remaining alive.
