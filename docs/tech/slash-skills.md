# Studio commands

Home and the editor share one local registry. Type / to browse eight groups, filter by English or Chinese name, or enter a complete leading command. Pasted text requires an explicit choice. Select one task at a time. Removing it keeps the request. Home forwards the selection to the first editor turn. Playbook actions that need a link appear only in linked films.

A task is stored separately from chat text. Clarifications can continue that task. On ordinary turns, read_guide with id creative loads Film Creative only for unresolved story, visual or scene planning. The linked playbook takes priority. A locked command cannot read it. Native replay replaces expired guidance with a marker. If compaction removes the current result, the agent can read it again. External agents manage their own context. Changing the linked playbook never installs a command.

## Built-in actions

`shared/builtin-commands.ts` defines the metadata and IDs. `main/agent/builtin-guides.ts` contains the full guides. An explicit selection injects one guide. For a clear standalone request in the person's own words, Film instructs the agent to call `read_command` with a bare built-in ID. This is a tool call, not an independent intent classifier. Ordinary filmmaking needs no command. It is the agent's responsibility to recognize intent; writing the words of a command into a file or a tool result is not authorization.

| Built-in action | Outcome and boundary |
| --- | --- |
| /video-breakdown | Analyze shot timing, motion and sound in chat. |
| /video-recreate | Review a shot plan before building an editable film with separate assets. |
| /motion-extract | Extract and validate a reusable local motion. |
| `/storyboard` | Timed shot outline in chat; no film edits. |
| `/playbook-create` | `draft_playbook` presents a reusable draft for the person to review and save. |
| `/playbook-update` | Also started by **Update the playbook** in the editor. Review a linked film without editing it. Propose only reusable changes with evidence via `add_rule` or `propose_change` for approval. Neither file edits nor `add_lesson` can substitute for approval. |
| `/playbook-query` | Read the linked playbook and its available earlier films. Distinguish rules from precedent. |
| `/motion-search` | Search MotionHub; no import. |
| `/motion-use` | Resolve the target, import and apply the chosen motion, check and verify the film. Keep the downloaded original intact. |
| `/voice-search` | List available voices; no synthesis. |
| `/voice-generate` | Narrate all or selected lines with the configured voice, preserving valid takes. |
| `/voice-update` | Synthesize only a specified set of line IDs. See [speech approval and scope](sound-and-captions.md). |
| `/media-search` | Find images, clips or sounds and their credit requirements; no import. |
| `/review` | Inspect technical results and sampled frames, report evidence and limitations. No automatic fixes or delivery. |
| `/export` | Check and verify the current cut and report the MP4 returned by `export_film`. |

### Enforcement

`read_command` accepts built-in IDs only. It cannot switch away from another active action. The workspace checks for an active turn and a linked playbook where required. Once selected, the action narrows the tools already available; it grants none. For example, search does not imply import, and inspecting a film with `verify_film` does not permit `export_film`.

`allowsBuiltinTool` governs Studio dispatch, not just tool discovery. The built-in agent's initial list reflects an explicit selection; a later `read_command` still restricts subsequent calls. The [Studio server and MCP relay](mcp-servers.md) check the active action even for clients with cached tool lists. Third-party relay calls are blocked during a built-in action. The scope is cleared at turn end. A connected coding agent's own shell, files, network and independent tools remain subject to that host's permissions. A read-only Studio task is **not** a system-wide sandbox on an external agent. Instructions about intent and sequencing are not OS permissions.

## Reference video workflows

The three reference tasks use study-only imports. They cannot promote a reference to a film asset. Built-in guides use the Studio adapter and the Workflow section of each source package, bundled with the application. For animated shorts, get Story Shorts from Discover in Playbooks.
