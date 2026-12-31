# door-ar

Point a phone at the "TAP THE DOOR" logo and the garage door opens on top of it.

Live page: https://yhwhdesign.github.io/door-ar/ (served from `main` by GitHub Pages)

| Branch | Use |
| --- | --- |
| `main` | What people see. Pushing here updates the live page in a minute or two. |
| `dev` | Work in progress. Not hosted: Pages serves one branch only. |

## Release dev to live

    git checkout main && git merge dev && git push && git checkout dev

## Files

- `config.js`: phone numbers, reviews, sound
- `app.js`: camera, tracking, playback
- `media/clip.mp4`: the ad. Picture on the top half, its transparency on the bottom half
- `media/voice.mp3`: the same voice, used when a phone blocks the video's own sound
- `media/target.mind`: tracking data for the logo. Must be rebuilt if the logo changes
- `design/`: logo to show on a screen, and the vinyl cut file

The page needs https (or localhost), because phones only open the camera on a secure page.

Tracking: MindAR and three.js, both MIT. Licenses are in `vendor/`.
