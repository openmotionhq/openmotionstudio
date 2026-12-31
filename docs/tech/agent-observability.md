# Agent diagnostics

Open the Tokens popover in the assistant header and select Agent diagnostics.
Context history is also available on the context ring and conversation compaction
dividers. Each editor owns one independent window. Use the expand/collapse button
for a compact always-on-top display. Closing the monitor leaves the editor and
the task running. Closing the editor closes its monitor. The panel reads local
telemetry only. It can display the latest task, another task on the page, the
current session, the project, all projects over 24 hours or 7 days, or all
retained projects. The daily and model summaries cover the selected scope.
Pages contain at most 40 records and can be shorter for large traces. Export
saves the page plus scope aggregates. Clear removes diagnostics for the current
project only, including aggregates. The film, chat and usage log remain intact.

## Navigation

- Pick a task using the title above the dashboard. Current-project titles can
  use the beginning of a nearby timestamped user request. This local match is
  approximate. Text is never stored in telemetry or included in JSON exports.
- Overview links to a tool's calls or a failed event. Execution has a zoomable
  timeline, event list, model samples and per-tool totals. The first twelve
  categories have overview tracks. Filter by name to narrow the set.
- Context can show a task or the full retained session across report pages.
  Click a diamond to inspect its corresponding compaction.
- Film groups requested timestamps by version. Selecting a current-project frame
  seeks the current edit, not a historical render. Other projects open event
  details instead. Ordinary monitoring never issues preview commands.
- Issues shows later successes of the same tool when observed. These are
  evidence of subsequent activity and cannot prove that an issue was resolved.

## Interpreting the measurements

- A task starts when the workspace has chosen its agent. Elapsed time includes
  waiting for the user. Tool bars can overlap. Their durations are the interval
  between the two observed tool events. A missing result leaves duration unknown.
- The built-in adapter measures the completion and first text callback of ordinary
  model calls. The context limit for automatic compression comes from the harness.
  Codex reports usage at sampling boundaries and separate compaction items. Claude
  Code can report pre-compression token count and trigger at a compact boundary.
  ACP usage updates are optional. A successful ACP compact command is a Studio
  marker, with no claim about the internal algorithm or exact amount reclaimed.
  Custom agent IDs and model IDs use the same workspace events.
- The context curve is sampled, not interpolated token accounting. Context samples
  include cached input. A task's accumulated provider usage is separate. A dash
  means unavailable. Zero in a provider's normalized token breakdown can include
  provider fields omitted by its protocol. Call samples can be a subset of usage.
- A confirmed completion generates one compaction row. Start notifications,
  recovery, reset and context drops do not count as additional completions.
  The change uses the last reported pre-compression input or native pre-token
  count and the next ordinary input sample in the same retained session.
  Intervening tool results or user input can change this number. A manual
  compaction's own summary usage is excluded. A recovery or reset breaks pairing.
  File reads after compaction do not establish memory loss.
- A repeat inspection means an identical requested time and observed build
  version in a task. No extra file reads or file hashes are needed.
- A session is local to the open workspace and agent. Earlier tasks from before
  diagnostics were enabled are not reconstructed. Conversation history links
  use the reverse order of retained compactions across the project.

## Runtime and storage

The workspace captures bounded metadata synchronously and schedules delivery.
No agent request waits on a database, IPC query or network call for diagnostics.
A worker under the main build writes SQLite WAL batches in the application user
data directory under observability/telemetry.sqlite. The worker receives the
project path to compute a local project ID. The database and exports use the ID.
Do not include prompts, completions, reasoning text, file contents, tool arguments,
shell commands, screenshots or provider credentials in telemetry. Agent, model
and tool identifiers, usage and timing are visible in exports.

The producer uses a maximum of 4,096 queued packets and reserves capacity for
lifecycle events. It sends batches of 100 with acknowledgments. Worker failure
is isolated and further startup stops after three failures. A failed batch may
be lost. The UI shows known drops. Polling is limited to active pages while the
dialog is open. Shutdown attempts a final bounded flush.

The worker reduces event detail after 30 days, retains compaction markers up to
180 days, and removes tasks after 365 days. A periodic size check evicts older
tasks when live SQLite pages exceed 490 MiB. This is a soft target. The WAL,
free pages and growth between checks can temporarily exceed it.

## Verification

Run from apps/desktop with pnpm typecheck, pnpm test:observability and pnpm test.
The benchmark builds a separate Electron worker and uses a temporary user data
directory. It measures synchronous event latency and compares synthetic task
replay with and without collection. The replay includes fixed waits and real
SQLite writes. The benchmark does not call a live model or measure film FPS.
The Electron smoke test holds a local mock model open, delivers two preview cues while monitoring, then checks completion and clearing. The worker integration test requires the production build. Agent fixtures cover
the native protocols without sending new requests to a live account.
