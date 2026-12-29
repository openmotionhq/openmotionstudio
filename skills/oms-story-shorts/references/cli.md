# Local production

Use the installed oms skill, its film-format.md and the local OMS CLI. If missing, explain how to install the companion. Inspect the project first. For a new project follow the base playbook selection and use oms init "PROJECT" only for a fresh directory. Keep all sources relative to it. The example is a standalone sketch to study or copy into a new empty example folder, never overwrite the person's film.

- After the first drawing and each revision run `oms check "PROJECT" --json`. Read the returned scene times, warnings and runtime.
- Inspect `oms still "PROJECT" --at 1.25 --out "NEW.png"` at appropriate in-range times. Use fresh output paths. Offer `oms preview "PROJECT"` for timing review.
- Check local clips with ffprobe for dimensions, streams, frame rate and duration. Use only authorized files and local tools. A generator is optional. Keep external study material separate from deliverable assets.
- For effects use oms sound as described in the base skill. For authorized narration use oms voice and recheck timing. For a requested MP4 use `oms render "PROJECT" --out "NEW.mp4"` with FFmpeg and verify duration and audio streams with ffprobe. Never claim a review or export you could not perform.
- For a series keep reusable rules separate from this episode and follow the base playbook workflow.
