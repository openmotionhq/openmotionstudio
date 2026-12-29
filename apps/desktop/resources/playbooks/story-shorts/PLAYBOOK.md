# Story Shorts

## Brief

Create an editable character-driven ink cartoon. Default to 9:16 at 24 fps, 15–45 seconds unless the brief says otherwise. The 12-second owl study is a demonstration only. For a new story replace its scenes and notes, do not inherit its characters, ending, silence or props. Preserve approved work when revising.

## Inputs

Accept an idea, script, artwork, existing scene or a named shot. Respect locked dialogue, ending, audience and duration. For a plan only, return timed beats. For a preview stop after a playable animatic.

## Structure



#### 1. Choose the scope
Work in the person's language. Accept a premise, script, existing project, approved art or named shot. No reference video is required. Inspect existing work first. Respect exact dialogue, runtime, orientation, audience, accessibility and existing series rules. For a new short without a brief use 9:16, 24 fps and 15–45 seconds. The first supported look is Deadpan Ink (墨线冷面卡通). If the requested treatment conflicts, resolve it before drawing. Preserve a supplied ending. For an idea, give the character a concrete want, establish an expectation, interrupt it, then let one visible choice land the ending. Ask one consequential question only when needed.

Match the requested deliverable. For ideas or a written plan only, return timed beats without edits. For a character sheet or prompts only, deliver that stage. For a preview stop after a playable animatic. For a revision keep unaffected scenes, assets and locked choices. For a full film continue through review. Never start a fresh film over existing work without permission.

#### 2. Make time visible
For production, read the brief, project memory, existing shot notes and actual film. Establish film.md before building. Record the premise, duration, aspect, ending and an ordered list of stable shot IDs. Budget setup, turn, reveal and reaction in frames. Plan visible action, framing, camera, sound cue or silence, renderer and end pose per shot. Sum durations against the target. Use the same IDs in shots.md and film.tsx.

Build one representative Scene, check it and inspect a still before expanding. Then make a complete playable animatic in film.tsx early. Draw distinct silhouettes, props, sight lines, scale changes and readable action with inexpensive original shapes. Include provisional lines, deliberate holds and sound cue timing. Avoid a slideshow of labels. Play through the cut points and inspect the reveal at actual speed when possible. Show the preview, runtime and one concrete choice before costly work. If the person wants staged review, wait here and again at the key pose. If they asked for continuous production, proceed within authorization. Never treat silence as approval.

#### 3. Lock the look and make the shots
Settle one hero pose in the hardest framing and one location key before propagating. Use the ink direction and continuity notes below. Record what is proposed versus approved. Choose the least costly faithful renderer per shot. Prefer original layered drawings for holds and reactions, precise code for type, props and camera, and supported generation for actions that need it. Separate performance, lettering, sound and framing. A paid or external step requires authorization covering the service, material, count, duration and cost if known. Disclose unknown costs and retries. Never submit private material or consume credits on a guess.

Replace rough components in place. Preserve shot IDs, handles and composition across passes. Check each new asset before depending on it. With no generator, produce a complete limited-animation cut from original drawings when feasible. If the requested performance needs missing material, keep the playable draft, identify unfinished IDs and supply exact per-shot prompts, required inputs and expected duration. Never call a placeholder a final take.

#### 4. Sound, revise and deliver
Keep a deliberate sound plan even for a silent film. Recheck cuts after speech or timing changes. Inspect the opening, both sides of each cut, the fastest action, reveal and final hold. Review character, screen direction, props, crop, legibility, clipping and sound sync. Correct visible issues, then run the host's final checks after the last edit. State the actual duration, changed shot IDs, preview or final status, what was seen or heard, unresolved work and the exported path only when an export succeeded. Keep the editable project. Offer one useful next action such as revising a reaction or preparing a reusable series playbook.

## Craft

### Deadpan Ink • 墨线冷面卡通

The world overreacts. The actor spends almost no energy acknowledging it. Put the absurdity in a prop, spatial reveal or delayed decision. Let the viewer discover the joke. Avoid explanatory captions and a narrator repeating what is plainly visible.

### Draw a specific world
- Start with three thumbnail silhouettes. Choose one readable at phone size. Give the lead an asymmetric shape, a characteristic posture, one repeatable costume seam and one identifying prop. Use an unbroken outer contour with tapered corners, fewer interior marks and a stable, slightly irregular hand. At 540 pixels wide try a 5 px outer stroke and 2–3 px interior strokes. Scale with the frame. Never randomize the line per frame.
- Use large opaque fills and one angular shadow shape. Example night office palette: ink #211C30, wall #575490, shadow #39365E, desk light #FFCE73, skin #E99061, alert #EA493D. Reserve the hot accent for the story event. Change light with location. For daylight try pale mint walls, petrol shadows and apricot light. Test the lead against both backgrounds in silhouette. Keep detail in a few background clusters away from the face.
- Build a heavy upper lid, small stable pupils and a mouth with very few control points. Draw alternate keyed poses for a blink or glance. Hold the head still through the surprise. Keep eye target and pupil count consistent. Use a separate editable layer for every readable sign, screen or subtitle. Leave empty space in generated artwork for it.
- No plastic highlights, airbrushed gradients, decorative grain, gratuitous shake or texture flicker. One strong diagonal of light can explain the room. Keep geometry and cast shadows attached to their objects.

### Stage the joke
Design the last frame first. Draw a line between the actor and the object and stay on one side of it until a clear re-establishing shot. Alternate scale with intent. Frame the face and the evidence together if cutting would explain the joke too early. Try timing at 24 fps, then adapt:
- Reaction: let the event finish, wait 8 frames, change the eyelid in 2 frames, hold for 18. Lengthen the stillness before exaggerating the face.
- Snap push: move the camera toward a specific eye or prop over 9 frames, most distance in the first 4. Ease out into a hard hold. Keep the target anchored.
- Reveal: start tight enough to hide evidence, widen for 20–36 frames, preserve perspective with separately drawn depth planes and settle before the reaction. For a large viewpoint change draw a second view or use an authorized performance clip.
- Return: repeat the opening composition with one changed object. A sound returning one beat late can close the story without dialogue.

### Generation recipes when supported
Write complete prompts in the person's language. Substitute concrete values. Never send instructions with missing fields.
1. Key pose: identify body proportions, face, costume seam, grip, gaze, expression, clean readable pose, ink weight, hard shadow and a plain contrasting ground. Save one accepted reference per recurring subject. No labels.
2. Shot key: supply the approved character and location when the tool accepts references. State which defines identity and which defines light. Name framing, axis, prop positions, start pose, empty text area, ratio and palette. Inspect the returned picture against the key.
3. End pose: for a major reveal use the accepted start as the anchor. Describe only the changed pose, camera and revealed space. Skip for a hold or an unsupported endpoint. Protect hands, costume, screen direction and light.
4. Take: specify seconds, one continuous shot, action timing, final hold, fixed background actors and no new lettering or cuts. Inspect beginning, action peak and end for drift. On failure isolate one cause, shorten the action or split on contact. After two unsuccessful corrections change the staging. Never retry outside the agreed budget.


### Project continuity and production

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


## Checklist

- Check stable shot IDs, frame totals and the setup, interruption, reveal and reaction in playback.
- Compare character silhouettes, gaze, screen direction and prop placement across each cut.
- Check the final hold, sound cues, intentional silence and any unfinished placeholders.
- Verify the editable film before delivery. Export only when requested.

## House rules

