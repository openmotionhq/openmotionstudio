## Project continuity and production

### Keep decisions usable after reopening
Keep a compact ## Project memory near the top of film.md. Include approved look, last completed stage, pending choice, stable paths and the next shot. Use shots.md for the working ledger on multi-shot work. Keep these ordinary, human-readable project files. Do not create a second runtime or depend on hidden chat history.

Example entry for a proposed shot:
- s03-stamp | 72 frames at 24 fps | close, locked | ink clerk raises a stamp, stops just above paper | stamp in right hand, lamp left | original drawing | silence until contact | rough, awaiting timing review
- Actor clerk-v1 | pear-shaped coat, square glasses, short left cuff, low quiet delivery | parts/Clerk.tsx
- Room counter-v1 | light from screen left, stamp pad on right, mint wall | parts/Counter.tsx

Use actual paths only. For each recurring actor record silhouette, face, costume, voice if any, approved reference or reusable drawing and variations. For locations note layout, palette, light direction and fixed prop positions. Track entry and exit states per shot. Include source, rights, selected take and any pending generation instructions without secrets. Preserve the difference between a proposal and a confirmed choice. For a new episode carry confirmed series rules via the linked Playbook, check actual asset availability and keep episode-specific twists out of shared rules.

On resume compare the ledger with film.tsx, media and the latest request. The checked film determines actual timing. Reconcile manual edits before continuing. Never regenerate an accepted shot because a chat thread changed. If only one beat changes, edit its Scene or component and adjacent continuity, shift dependent cues, inspect both joins and update the ledger. Preserve older takes under unique names. A shared rig change affects every instance, so isolate local variants.

### Render and listen
Use stable Scene IDs and named Layer IDs. Keep the Film structure in film.tsx and reusable drawings in parts/. Use scene-local useTime() inside a layer, pure frame-derived poses and a clamped clock. Draw distinct key poses for hands, cloth and facial acting. Animate real joints and contacts. Do not stretch a flattened portrait to fake acting. Keep the camera independent. Import approved footage into Video, trim to the beat, check the last frame and keep an editable overlay for text. Video is muted, so design audio separately.

For each scene identify one sound cue or an intentional gap. Place Sound events on the right clock, use available licensed effects or original permitted sources, and keep sound off the punchline if silence sells it. Use Line for spoken words, stable IDs for retakes and timed captions when requested. Do not bill for temporary speech. A recording or synthesized line can change duration. Recompute positions, caption clearance, final length and sound offsets. Check once muted for readability and listen once for overlap and the pause before the payoff if playback is available.

Example cut: 0–4 s a night clerk lifts a stamp. 4–7 s the form sprouts a second signature box just as the stamp lands. 7–12 s a wider angle reveals a forest of boxes. The clerk turns the stamp over to a tiny spare stamp. Keep the same sleeve and prop throughout. A request to hold the last look longer changes the reaction and any downstream cue, not the first two drawings.
