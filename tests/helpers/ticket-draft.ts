/** A ticket draft in the shape `tasks-writer` produces; `over` replaces top-level fields. */
export function ticketDraft(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'Channel opt-in',
    derived_from: ['PRD-0001'],
    related_adrs: [],
    depends_on: [],
    skeleton: {
      description: 'Users choose which channels notify them',
      scope: 'Opt-in per channel; no quiet hours',
      acceptanceCriteria: 'One requirement plus regression and lint',
      subTasks: 'Table, then screen',
      technicalNotes: 'Follow the preferences module pattern',
      diagrams: 'None',
      openQuestions: 'None',
    },
    sections: {
      description: { what: 'Per-channel opt-in', why: 'Users want fewer notifications' },
      scope: { inScope: ['Opt-in per channel'], outOfScope: ['Quiet hours'] },
      acceptanceCriteria: [
        'PRD-0001#FR-01: a user opts in per channel',
        'Regression: tests/notifications/ pass',
        'Linter passes on the changed paths',
      ],
      subTasks: [
        {
          id: 'ST-01',
          subTask: 'Add the channel_opt_in table',
          dependsOn: [],
          status: 'todo',
          notes: 'backend/migrations/ (new)',
        },
        {
          id: 'ST-02',
          subTask: 'Build the opt-in screen',
          dependsOn: ['ST-01'],
          status: 'todo',
        },
      ],
      technicalNotes: ['Pattern: backend/app/preferences/use_cases.py'],
      diagrams: { c4: [], other: [] },
      openQuestions: [],
    },
    ...over,
  };
}

/** The ticket draft with other sub tasks. */
export function draftWithSubTasks(subTasks: unknown, over: Record<string, unknown> = {}) {
  const draft = ticketDraft(over);
  return { ...draft, sections: { ...(draft.sections as Record<string, unknown>), subTasks } };
}

/** The text of a ticket file as it was before its table had the "Depends on" column. */
export function inOldShape(text: string): string {
  return text.replace(
    /^(\| (?:ID \| Sub task|ST-\d+ \| [^|]*) )\| [^|]* (?=\|)|^\|---(?=\|---\|---\|---\|---\|$)/gm,
    (_, row?: string) => row ?? '',
  );
}
