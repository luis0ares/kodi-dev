# Status, gates and open questions

## Document statuses

| From | To | Who | Needs |
|---|---|---|---|
| (created) | `draft` | CLI | The creation gate of the artifact (below) |
| `draft` | `review` | You or the human | `kodi spec lint` clean, zero open questions |
| `review` | `draft` | You or the human | Nothing; changes were requested |
| `review` | `approved` | **Human only** | Lint clean, no `TBD` left, every related ADR `approved` |
| `approved` | `deprecated` | The CLI | The replacement named with `kodi spec supersede` is approved |

- An HLD has only `draft` and `approved`; the human moves it straight to `approved`.
- `deprecated` is final. A replacement is a new artifact of the same kind. Name it with
  `kodi spec supersede <old ID> --by <new ID>`, which needs no human: the old one
  records it in `superseded_by` and stays `approved`. **It becomes `deprecated` only
  when the replacement is approved** — at once, if the replacement already is.
  `set-status … deprecated` is refused.

```bash
kodi spec set-status PRD-0003 review
kodi spec set-status PRD-0003 draft
kodi spec supersede PRD-0003 --by PRD-0009   # PRD-0003 records superseded_by: PRD-0009, still approved
# approving PRD-0009 deprecates PRD-0003
kodi spec supersede PRD-0003 --cancel        # withdraw it while PRD-0009 is not approved
# approved is the human's: --human plus KODI_HUMAN=1 in their own shell.
```

When the human says "approve it" in the conversation, tell them the command to run. Do
not run it for them.

## Creation gates

| To create | This must hold |
|---|---|
| HLD | Nothing |
| PRD | Every HLD in `--from` is `approved` |
| ADR | The HLD at the root is `approved`. A PRD or FDD in `--from` may still be `draft` |
| FDD | Every PRD in `--from` is `approved` |
| Tickets | `kodi spec ready <HLD-ID>` passes (below) |

A refused creation names what is missing. Report it to the human; do not work around it.

## Ready for tickets

```bash
kodi spec ready HLD-0001
```

Lists the HLD and every artifact that derives from it, directly or through another
artifact, with `status` and `open_questions`. It passes only when **all** of them are
`approved` with `open_questions: 0`.

- A `deprecated` artifact in the chain **fails** the check. It normally means something
  went wrong in this planning; stop and tell the human.
- Reopening an approved HLD (back to `draft`) leaves its derived artifacts as they are
  but blocks new derived artifacts and tickets until it is approved again.

## Open questions

An open question is a filled row of the artifact's Open Questions table.

1. **Raise one:** add a row (question, owner, due). Do not guess in the section instead.
2. **Resolve one:** write the answer into the section it belongs to, replacing the
   uncertain text, then delete the row. Never leave the old text beside the new.
3. **Sync the count:** run `kodi spec lint <ID> --fix`. It rewrites `open_questions` and
   the other CLI-owned values. Nothing else in the file changes.

```bash
kodi spec lint PRD-0003           # check one artifact
kodi spec lint                    # check everything
kodi spec lint PRD-0003 --fix     # also rewrite open_questions and CLI-owned tables
kodi spec list --json             # open_questions per artifact, without opening files
```

`/kodi-clarify <HLD-ID>` works through the open questions of one HLD's chain, at most
twenty per run, one at a time.

## Ticket statuses

`Pending` → `In progress` → `To review` → `Done`. See `references/tickets.md`.
