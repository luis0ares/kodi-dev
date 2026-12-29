/**
 * The variable a human sets in their own shell for the steps only a human takes:
 * approving a document, reopening an HLD, moving a ticket to Done. The SessionStart hook
 * never injects it, so an agent's session does not carry it.
 */
export const HUMAN_ENV = 'KODI_HUMAN';

/** True when the caller passed `--human` and has `KODI_HUMAN=1` in the environment. */
export function isHuman(human: boolean | undefined, env: NodeJS.ProcessEnv): boolean {
  return Boolean(human) && env[HUMAN_ENV] === '1';
}

/**
 * Refuse a human-only step unless both `--human` and `KODI_HUMAN=1` are there, so no
 * single habit of an agent reaches it. `what` names the step in the refusal.
 */
export function assertHuman(
  what: string,
  human: boolean | undefined,
  env: NodeJS.ProcessEnv,
): void {
  if (isHuman(human, env)) return;
  throw new Error(`refused: ${what} — a human runs it with --human and ${HUMAN_ENV}=1.`);
}
