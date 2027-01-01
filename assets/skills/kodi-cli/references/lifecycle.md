# Status, gates and open questions

## Document statuses

| From | To | Who | Needs |
|---|---|---|---|
| (created) | `draft` | CLI | The creation gate of the artifact (below) |
| `draft` | `review` | You or the human | `kodi spec lint` clean, zero open questions |
| `review` | `draft` | You or the human | Nothing; changes were requested |
| `review` | `approved` | **Human only**, by answering the approval question | Lint clean, no `TBD` left, every related ADR in force; for an FDD, every PRD it derives from in force |
| `approved`, `amended` | `superseded` | The CLI | The human approves the document that replaces it |
| `approved` | `amended` | The CLI | The human approves a document that corrects it |
| `amended` | `approved` | The CLI | Its last correction is deprecated |
| `approved`, `amended` | `deprecated` | **Human only**, by answering the approval question | A reason, and nothing waiting to replace or correct it |

- **In force** means `approved` or `amended`. Every check that needs a PRD, FDD or ADR in
  force takes both.
- `superseded` and `deprecated` are final. `kodi spec set-status` sets neither of them,
  nor `amended`.
- An HLD has only `draft` and `approved`; the human approves it straight from `draft`.
  Reopening an approved HLD (back to `draft`) is the human's too, by answering its
  reopen question.

```bash
kodi spec set-status PRD-0003 review
kodi spec set-status PRD-0003 draft
```

Approving, deprecating and reopening an HLD are the human's. When one is due, or the human
says "approve it", "deprecate it" or "reopen it" in the conversation, ask the approval
question (the `kodi-cli` skill, "The approval question"). On the approving answer, run it
yourself:

```bash
kodi spec set-status PRD-0003 approved   # after the human's Approve
kodi spec set-status HLD-0001 draft      # reopen, after the human's Reopen
kodi spec deprecate ADR-0007 --reason "The project no longer runs background jobs"   # after the human's Approve
```

Without that answer the CLI refuses all three. Approving writes `approved_by` (the git
user) and `approved_at` into the front matter; reopening an HLD removes them. Unset git
`user.name` or `user.email` refuses the approval: ask the human to set them with
`git config`.

## Change a document in force

What a PRD, FDD or ADR in force says is never rewritten. Propose one of these; the human
chooses.

| Choice | When | What the human's answer does |
|---|---|---|
| **Correct** it: `kodi spec amend` | The change is small and the rest still holds | It becomes `amended` and the correction `approved`; both are in force and read together |
| **Replace** it: `kodi spec supersede` | A reader could no longer follow it with a correction beside it | It becomes `superseded` and the new one `approved` |
| **Deprecate** it: `kodi spec deprecate` | It stopped being true and nothing takes its place | It becomes `deprecated`, with the reason |

### Correct or replace

1. Create the new document, of the same kind.
2. Name what it does while it is `draft` or `review`. Naming needs no human and changes no
   status:

```bash
kodi spec supersede PRD-0003 --by PRD-0009         # PRD-0009 will replace PRD-0003
kodi spec supersede PRD-0003 --cancel              # withdraw it while PRD-0009 is not approved
kodi spec amend PRD-0003 --by PRD-0010             # PRD-0010 will correct PRD-0003
kodi spec amend PRD-0003 --by PRD-0010 --cancel    # withdraw it while PRD-0010 is not approved
```

3. Fill it, move it to `review`, and run `kodi spec get <ID>`: it prints what its approval
   replaces, corrects and takes along, which the approval question has to show.
4. Ask the question. The old document changes when the human approves the new one.

- A document corrects exactly one other. One document can have several corrections, and a
  correction can be corrected too.
- **A replacement takes along the corrections of what it replaces:** they become
  `superseded` with it. What still holds in them goes into the replacement.
- Replacing a correction puts the new one in its place; the corrected document stays
  `amended`.
- A document cannot leave force while another waits to replace or correct it. The refusal
  says which: have it approved, or cancel it.
- **`kodi spec amend` is not `kodi tickets amend`**, which edits the content of a ticket.

### Deprecate

1. Agree on the reason with the human: one line, 300 characters at most.
2. Run `kodi spec get <ID>` for the corrections it takes along, and ask the `deprecate`
   question.
3. On `Approve`, run `kodi spec deprecate <ID> --reason "<text>"` with the same text.
4. It lists the documents still in force that derive from it. They did not change: ask the
   human about each, one by one.

Deprecating a correction takes it out of the document it corrected, which is `approved`
again when no correction is left.

A `deprecated` document with no reason gets one the same way; only the reason is recorded.

### Documents from an earlier kodi

`kodi upgrade` brings them to these statuses and links; only the human runs it. Until then
they are read as if it had run, and `kodi spec lint` warns about each one.

## Creation gates

| To create | This must hold |
|---|---|
| HLD | Nothing |
| PRD | Every HLD in `--from` is `approved` |
| ADR | The HLD at the root is `approved`. A PRD or FDD in `--from` may still be `draft` |
| FDD | Every PRD in `--from` is in force |
| Tickets | `kodi spec ready <HLD-ID>` passes (below) |

A refused creation names what is missing. Report it to the human; do not work around it.

## Ready for tickets

```bash
kodi spec ready HLD-0001
```

Lists the HLD and every artifact that derives from it, directly or through another
artifact, with `status` and `open_questions`. It passes only when the HLD is `approved`
and everything else is in force, with `open_questions: 0`.

- **Left out of the check**, and listed with the reason: a `deprecated` artifact, and a
  `superseded` one whose last replacement is in force or was itself deprecated.
- A `superseded` artifact whose last replacement is not in force **fails** the check.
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
