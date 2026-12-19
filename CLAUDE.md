@AGENTS.md

# Keep the history page current

`/history` (public since 2026-12-19: linked from the home page and in the sitemap; data in `src/lib/history.ts`) is the record of ImagineX. Bump its `lastmod` in `public/sitemap.xml` when you add to it. In the same commit as any of these, add an entry to `history.ts`:

- a game launches on the shelf: a `launch` entry with `builtWith` (the model that built it), and add the model to `models` if it is new to ImagineX
- a game ships a major update (new mode, new content, big rework): an `update` entry
- the console itself changes in a way worth remembering: a `platform` entry

Write entries in plain words a kid can read. Leave out unlisted pages (The Grump, kyootbot) and games that have not launched, and never name new pigs.

# Home page words

The home page is an app, so the text search engines and AI assistants read comes from `src/app/HomeAbout.tsx` (rendered under the splash, under the nickname prompt and at the foot of the shelf) and from `src/app/llms.txt/route.ts`. Both build their game list from `gameSeo`, so a new game appears by itself, but check the intro copy and the FAQ still read true when the shelf changes. Only state things that are true of every game.
