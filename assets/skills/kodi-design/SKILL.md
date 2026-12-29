---
name: kodi-design
description: >-
  Optionally design one feature's UI as a visual artifact before it is planned: capture
  the user story verbatim, find the tools and skills this project and session have for
  drawing it, grill the human on what to build, for whom, which states and which visual
  libraries, then build the artifact — a canvas, a Figma file, a static HTML page or
  whatever the environment offers — iterate on it with the human until they approve
  it, and save it under the design folder, where /kodi-plan picks it up if it exists.
  It is never required and no other command asks for it. Use only when the user runs
  /kodi-design <story>, or says "design this screen first", "mock this up", "draw the
  artifact", "prototype the UI before we plan", "make the canvas for this feature".
---

# /kodi-design <user story> — an optional artifact, before the plan

`<design>/` is the `design` path in `.claude/kodi-dev.yaml`; the session context lists
it.

**This step is optional.** Nothing requires a design artifact, and no other command
recommends this one. Run it only because the human asked.

You do this in the session: you talk to the human and you draw. When an approved
artifact exists for a story, it is the source of truth for everything visible:
`/kodi-plan` plans from it, the tickets name it in their technical notes, and the build
builds what it shows.

## 1. The user story is the anchor

Copy the text after the command exactly, typos included. A path → the file's content.
No story → ask for one sentence: who, wants what, so that what. The story goes
verbatim into the artifact's entry and, later, into the HLD.

## 2. Find what to draw with, before asking

Evaluate first; ask only what you could not settle.

- **Tools.** Look at what this session can actually use to make a visual artifact: an
  artifact or canvas tool, a Figma connector, a design MCP server, a browser to render
  a page. With none of those, a static HTML page saved in the repo always works.
- **Skills.** List the skills installed in this project (`.claude/skills/`) and the
  ones the session offers, and pick those that serve this design: a design-quality
  skill, the component library's skill, an artifact-authoring skill, the framework's
  pack. Invoke the ones you pick when you draw.
- **The visual system.** From `CLAUDE.md`'s stack and the tree: the component library,
  the icon set, the styling, and the design-system document if the project has one.
  Read the existing screens nearest to this feature.

Then tell the human in one short block what you will draw with and why. When more than
one tool fits, the first question in section 3 offers them, the recommended one first.
When nothing fits — no tool beyond HTML is acceptable to the human, or the visual
system cannot be read from the tree — ask.

## 3. Grill, twenty questions at most, one at a time

`AskUserQuestion`, one question per call: the decision and what changes with it, the
sentence of the story that admits two readings quoted, two to four concrete options,
the recommended one first with the reason. In priority:

1. **What it is and for whom:** the screens or surfaces, who uses each, what they
   accomplish there.
2. **How it behaves:** the flow between screens, and the states each must show —
   empty, loading, error, edge, permission-denied.
3. **What it is built from:** which visual libraries and components, and anything the
   existing design system lacks.
4. **Where it runs:** breakpoints, the mobile width, density, accessibility needs.
5. **Tool**, when section 2 left more than one.

A question the tree answers is answered by `Grep`, not asked. Stop at twenty or when the
human says so. Record every answer verbatim.

## 4. Draw it

Build the artifact with the tool and skills you chose:

- One artboard, frame or page section per screen and per state that matters, with real
  copy in the product's language, not placeholder text.
- An anatomy view where data appears: which field each part shows, and what the data
  does not carry.
- Notes beside the artboards for the rules a drawing cannot show — validation, ordering,
  who may see what. The notes are part of the design.
- The project's own components, tokens and icons, so the build can match it.

Show it to the human and iterate. Each round, change what they ask and say what moved.
It is approved only when they say so.

## 5. Save it

Under `<design>/<slug>/`, `<slug>` two to four kebab-case words naming the feature:

- The artifact's own files: the canvas snapshot, the exported frames, or the
  self-contained HTML page.
- A Claude Design canvas is saved as the canvas holds it, under `<slug>/canvas/`:
  `canvas.json` and every `*.dc.html` artboard and support file at its own path, byte
  for byte (the folder must not be reformatted). Each uploaded picture or font an
  artboard links as `/_blob/<id>` is read by its id and saved as
  `canvas/_blob/<id>.<ext>`, the links left as they are. `kodi artifacts` then shows it
  as the canvas it is: the artboards where they were placed, the notes, the pages, each
  artboard opening full window, working when it is interactive. Put the canvas link in
  the row's artifact column: the viewer's "Open original" opens it.
- An entry in `<design>/README.md`, created if missing, one row per artifact:

  | directory | artifact | version | status |
  |---|---|---|---|
  | `<slug>/` | the canvas or Figma link, or the HTML file | the tool's version id, or `—` | Draft \| Approved, with the date and who approved |

  and below the table a section per artifact: the owner's words verbatim, the tool,
  the libraries chosen, and one line per artboard saying what it holds.

A saved copy is a snapshot of the version in its row. When the canvas changes later,
the copy is stale until it is saved again and the row updated.

Commit the folder and the README together.

A design artifact is not an HLD, PRD, FDD or ADR: it has no front matter, no ID and no
status in the kodi CLI. Its status is the row in `<design>/README.md`.

## 6. Close

```
Design: <design>/<slug>/   Approved
Next:   /kodi-plan <the same story>
```

`/kodi-plan` finds the artifact by its entry and plans from it.

## Not done here

- Writing an HLD, a PRD or tickets. This step ends at the approved artifact.
- Approving the artifact for the human, or saving it as Approved before they said so.
- Inventing a token, component or pattern the visual system lacks without asking.
