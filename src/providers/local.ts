import type { ApproverFields } from '../approval.js';
import type { SubTaskStatus, TicketStatus } from '../templates/ticket.js';
import {
  FileTicketProvider,
  subTaskRows,
  type BoardState,
  type SubTaskRow,
  type TicketFile,
} from './base.js';
import type { Iteration, SubTaskState, TicketView } from './types.js';

/**
 * The local board: the ticket file is the board. The status of a ticket lives in
 * its front matter, the status of each sub task in its row, and the board is
 * whatever the files say.
 */
export class LocalTicketProvider extends FileTicketProvider {
  readonly name = 'local';

  constructor(cwd = process.cwd()) {
    super('local', cwd);
  }

  protected async boardStates(files: TicketFile[]): Promise<Map<string, BoardState>> {
    return new Map(
      files.map((f) => [
        f.key,
        { status: (f.doc.frontMatter.status as TicketStatus) ?? 'Pending' },
      ]),
    );
  }

  protected async subTaskStates(file: TicketFile): Promise<SubTaskState[]> {
    return subTaskRows(file.doc).map((row) => row.status ?? 'todo');
  }

  protected async publish(): Promise<void> {
    // Nothing follows a local ticket: the file is all there is.
  }

  protected async linkSubTasks(): Promise<string[]> {
    return [];
  }

  /** The status, and the approver once Done; a ticket that leaves Done loses its approver. */
  protected async writeStatus(
    file: TicketFile,
    status: TicketStatus,
    _assign: boolean,
    approver?: ApproverFields,
  ): Promise<void> {
    const fm = file.doc.frontMatter;
    fm.status = status;
    if (status === 'Done' && approver) Object.assign(fm, approver);
    else if (status !== 'Done') {
      delete fm.approved_by;
      delete fm.approved_at;
    }
  }

  protected async writeSubTaskStatus(
    _file: TicketFile,
    row: SubTaskRow,
    status: SubTaskStatus,
  ): Promise<void> {
    row.status = status;
  }

  protected async unpublish(): Promise<void> {
    // Nothing to remove elsewhere.
  }

  async listIterations(): Promise<Iteration[]> {
    throw new Error('the local provider has no iterations (azure only).');
  }

  async setIteration(): Promise<TicketView> {
    throw new Error('the local provider has no iterations (azure only).');
  }

  async list(opts: Parameters<FileTicketProvider['list']>[0] = {}) {
    if (opts.iteration) throw new Error('the local provider has no iterations (azure only).');
    return super.list(opts);
  }
}
