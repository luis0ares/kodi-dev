# Design artifacts — `kodi artifacts`, `kodi server`

Design artifacts come from `/kodi-design`, an **optional** step. Nothing requires one,
and no other command recommends it. When an approved artifact exists for the feature, it
is the source of truth for everything visible.

```bash
kodi artifacts --list          # slug, status, date, stale / link / no preview
kodi artifacts <slug>          # open one artifact in the human's browser
kodi artifacts --gallery       # the gallery of all of them
kodi server                    # the kodi server's home: every project
```

They are pages of the one kodi server: `http://127.0.0.1:41000/<project>/artifacts` and
`/<project>/artifacts/<slug>/`. kodi starts it in the background when it is not running,
and prints a URL only when no browser opened. Use `--list` to find an artifact from a
session; open one only when the human asks to see it. `kodi server --install-service` /
`--uninstall-service` change the human's machine (a systemd user unit or a launchd agent):
run them only when asked.
