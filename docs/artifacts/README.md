# Design artifacts

| directory                 | artifact                                                              | version           | status                             |
| ------------------------- | --------------------------------------------------------------------- | ----------------- | ---------------------------------- |
| `kodi-artifacts-gallery/` | https://claude.ai/artifact/JazxH7M7y8hm1TyAnnbdyg, snapshot `canvas/` | `1797262023-c35b` | Approved 2026-12-14 by Luis Soares |
| `kodi-server-redesign/`   | https://claude.ai/artifact/AFrNf7goio7fZqphbZXjeg, snapshot `canvas/` | `1798573592-1f78` | Approved 2026-12-29 by Luis Soares |
| `ticket-sheet-redesign/`  | https://claude.ai/artifact/WYp4riiJVfFSH52epQzhxP, snapshot `canvas/` | `1798642987-8a1f` | Approved 2026-12-30 by Luis Soares |

## kodi-artifacts-gallery

> i want a new command in kodi cli "kodi artifacts" this command lists all artifacts saved in the project locally by the path configured in kodi config file, the first option is to open in the browser an interface listing in miniature all saved artifacts but if i select an specific artifact, it needs to open it directly

Later: "keep the web server always up in background starting when the system boots up, if
we can't just ignore this" → `kodi server --install-service` (1.14.0; `kodi artifacts --install-service` in 1.13.0).

- **Tool:** Claude Design canvas. `canvas/` is the canvas at the version in the row:
  `kodi artifacts kodi-artifacts-gallery` shows it as it was made.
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

## kodi-server-redesign

> crie um novo artefato nos moldes da skill kodi-design para recriar todas as telas deste servidor porem com uma interface mais moderna e concisa, um menu por projeto onde eu consiga trocar entre artefatos, tickets e documentos, outro detalhe que quero corrigido e que quando estou visualizando um artefato e clico com o botao esquerdo do mouse para arrastar a pagina, famoso click de grab, alguns artefatos sao selecionados ficando azul, remova isso, outra feature, suporte a light e dark com botao de troca

Answers: the menu is a collapsible sidebar ("Sidebar recolhível"); the look is neutral and
dense ("Neutro e denso"); the drag-selection fix ships first, the redesign once approved
("Corrigir só a seleção azul já"). Approved with "salve o artefato e aplique as mudanças".

- **Tool:** Claude Design canvas. `canvas/` is the canvas at the version in the row.
- **Libraries:** none new. The server's pages keep plain HTML and CSS; the board keeps
  Tailwind and daisyUI, with its own light and dark themes in the same neutral tokens.
  Inter for text, a monospace face for IDs.
- **Decisions:** one shell for every screen: a sidebar per project (project switcher,
  Artifacts, Tickets, Documents with counts, the theme button, collapse); the theme follows
  the system until the viewer picks one, kept per browser; statuses are colored dots; every
  ID is a link; dragging a canvas never selects text; nothing scrolls under a sheet or a
  modal.

Artboards:

- `Artboard-g5u7.dc.html`: the whole server as one clickable prototype: projects, the
  artifacts gallery and a canvas, the tickets board and a ticket, the documents tree and the
  document sheet, in light and dark.
- `States.dc.html`: tickets empty, documents loading, the remote board unreachable, the
  server down, and the sheet's missing document and unreadable diagram in dark.

## ticket-sheet-redesign

> com o redesign pronto, eu quero ainda mudar como o ticket e mostrado no dialog, atualmente esta muito simples, por mais que exista um progress bar das sub tasks, ao abrir o ticket o dialog mostra tudo muito confuso, eu quero que os related adrs, prds, fdds sejam clicaveis e redirecione para o documento, e quero que guarde o estado do ticket aberto na url tambem, pois ao voltar a pagina o ticket e reaberto no dialog, crie uma componente melhor para listar as sub tasks

Later: "se uma task depende da outra, adicione tambem na interface qual ticket ele depende,
adicione algo visual tambem na listagem do boards dizendo que aquele ticket depende de outro,
atualmente exibimos apenas "after TASK-XXXX" mas isso e muito simples, adicione uma badge
talvez em vermelho, algo mais chamativo"; "adicione o frontmatter do ticket no sheet
tambem"; "adicione o componente onde aparece planning, depends on, derived from e related
adrs fixo durante o scroll do sheet, para estar sempre visivel no sheet"; "remova do
componente front matter no sheet do ticket as seguintes linhas, id, name, artifact, type,
status, derived from, related adrs, depends on e open questions"; "remova o header do front
matter, deixe ele sempre aberto". Approved with "aprovado".

Answers: a document link opens its sheet over the ticket ("Abre o sheet por cima"); the
ticket opens in a two-column side sheet ("Sheet lateral 2 colunas"); sub tasks are a vertical
timeline ("Timeline vertical"); the URL works like `?doc=` ("Igual ao ?doc="); every ID in
the text is a link ("Todo ID vira link"); on a phone the sheet is full screen and the side
column moves up ("Tela cheia, lateral sobe").

- **Tool:** Claude Design canvas. `canvas/` is the canvas at the version in the row.
- **Libraries:** none new. The board keeps Tailwind and daisyUI in the shell's neutral
  tokens; Inter for text, a monospace face for IDs; the colored status dots.
- **Decisions:** the ticket opens in a side sheet over 80% of the page, like the document
  sheet: the main column holds What/Why, sub tasks, acceptance criteria (over 8: the first 8
  and "Show all N"), scope and technical notes; the side panel holds Planning, Depends on,
  Needed by, Derived from and Related ADRs, and stays fixed while the sheet scrolls. A small
  front matter table (slug, author, created) sits under the title, always open. Every known
  HLD, PRD, FDD or ADR is a link that opens the document sheet over the ticket; every ticket
  on the board is a chip that opens it in the same sheet. `?ticket=` and `&doc=` keep the
  state in the URL, one browser history entry per step. A ticket waiting on one that is not
  Done shows a red "Blocked by" badge on its card and a red banner in the sheet; once every
  dependency is Done the badge turns neutral.

Artboards:

- `Main.dc.html`: the board and the ticket sheet as one clickable prototype: the URL, the
  trail, dependencies, the document sheet over the ticket, the sub task timeline, the red
  badges.
- `SubTasks.dc.html`: the sub task timeline in every state: done, in progress, promoted,
  todo, parallel, notes collapsed and open, the segmented bar.
- `Dark.dc.html`: the sheet in dark colors, a blocked ticket with 64 criteria collapsed.
- `Mobile.dc.html`: the sheet full screen on a phone, the details above the content.
- `States.dc.html`: a ticket the board does not have, a sparse ticket, a document that
  cannot be read, the ticket changing while it is open.
- `Anatomy.dc.html`: where each part of the sheet comes from, and what the data does not
  carry.
- `Cards.dc.html`: the board card before and after, and every state of the dependency badge.
