# Design artifacts

| directory                 | artifact                                                                 | version           | status                             |
| ------------------------- | ------------------------------------------------------------------------ | ----------------- | ---------------------------------- |
| `kodi-artifacts-gallery/` | https://claude.ai/artifact/JazxH7M7y8hm1TyAnnbdyg, snapshot `index.html` | `1797262023-c35b` | Approved 2026-12-14 by Luis Soares |

## kodi-artifacts-gallery

> i want a new command in kodi cli "kodi artifacts" this command lists all artifacts saved in the project locally by the path configured in kodi config file, the first option is to open in the browser an interface listing in miniature all saved artifacts but if i select an specific artifact, it needs to open it directly

Later: "keep the web server always up in background starting when the system boots up, if
we can't just ignore this" → `kodi server --install-service` (1.14.0; `kodi artifacts --install-service` in 1.13.0).

- **Tool:** Claude Design canvas. `canvas/` is the canvas snapshot at the version in the
  row; `index.html` is the gallery as `kodi artifacts` renders it, from sample data.
- **Libraries:** none. Plain HTML and CSS in the board's daisyUI light and dark colors,
  following the OS color scheme. The terminal uses kodi's `@inquirer` select.
- **Decisions:** one entry per `<design>/<slug>/` folder, described by its row here. The
  miniature is the artifact's own HTML in a scaled, sandboxed iframe. The gallery is served
  by a loopback `node:http` server on a port fixed per project. Search, status chips, empty
  and no-preview states, and a stale badge.

Artboards:

- `Main.dc.html`: the gallery in light colors, with cards for a page, an image, a link, no preview and a stale artifact.
- `Dark.dc.html`: the same gallery in dark colors.
- `Terminal.dc.html`: `kodi artifacts` as an arrow-key list, what each choice prints, and the shortcuts.
- `Empty.dc.html`: the gallery of an empty design folder.
- `Anatomy.dc.html`: where each part of a card comes from, and what the data does not carry.
