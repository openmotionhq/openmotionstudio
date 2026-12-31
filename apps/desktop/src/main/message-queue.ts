import { readReferences } from './agent/references';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { SavedComposer, MessageDraft, QueueAction, QueuedMessage, QueuePause } from '../shared/api';

// A project (including one supplied by somebody else) must never be able to enqueue instructions.
function queueFile(userData: string, path: string): string {
  const key = createHash('sha256').update(process.platform === 'win32' ? path.toLowerCase() : path).digest('hex');
  return join(userData, 'message-queues', `${key}.json`);
}

async function read(file: string): Promise<unknown[]> {
  let text: string;
  try { text = await readFile(file, 'utf8'); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  let items: unknown;
  try { items = JSON.parse(text); }
  catch { throw new Error('The saved message queue is invalid.'); }
  if (!Array.isArray(items)) throw new Error('The saved message queue is invalid.');
  return items;
}

async function save(file: string, items: unknown[]): Promise<void> {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, JSON.stringify(items), { flag: 'wx', mode: 0o600 });
    await rename(temp, file);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

// Separate from queued work. Restoring this file must never schedule a turn.
function checkComposer(value: SavedComposer) {
  const { entry, refs } = value;
  if (typeof entry?.text !== 'string' || !Array.isArray(refs)
    || (entry.task !== undefined && typeof entry.task?.key !== 'string')
    || (entry.quotes !== undefined && (!Array.isArray(entry.quotes)
      || entry.quotes.some(q => typeof q?.heading !== 'string' || typeof q?.text !== 'string'))))
    throw new Error('Invalid composer draft.');
  readReferences(refs);
  return { entry, refs };
}

export async function readComposer(data: string, path: string): Promise<SavedComposer | null> {
  const [value] = await read(queueFile(data, path) + '.draft');
  if (!value) return null;
  return checkComposer(value as SavedComposer);
}

export async function saveComposer(data: string, path: string, value: SavedComposer | null) {
  const file = queueFile(data, path) + '.draft';
  if (!value) return rm(file, { force: true });
  await save(file, [checkComposer(value)]);
}

/** One owner per open project. Persist the drafts, never permission to run them after reopening. */
export class MessageQueue {
  private pending = Promise.resolve();
  private reason?: QueuePause;
  // An interrupt authorizes exactly this draft, not the paused backlog or even an edited replacement.
  private authorized?: QueuedMessage;

  private constructor(private readonly file: string, private messages: QueuedMessage[]) {
    if (messages.length) this.reason = 'restart';
  }

  static async open(userData: string, path: string, validate: (value: unknown) => MessageDraft): Promise<MessageQueue> {
    const file = queueFile(userData, path);
    const ids = new Set<string>();
    const items = (await read(file)).map(raw => {
      if (!raw || typeof raw !== 'object' || !('id' in raw)) throw new Error('The saved message queue is invalid.');
      const { id, ...draft } = raw;
      if (typeof id !== 'string' || !id || ids.has(id)) throw new Error('The saved message queue is invalid.');
      ids.add(id);
      return { ...validate(draft), id };
    });
    return new MessageQueue(file, items);
  }

  /** Check both files before moving a project, including an empty source that could inherit another queue. */
  private static async moveFiles(userData: string, path: string, next: string) {
    const from = queueFile(userData, path);
    const to = queueFile(userData, next);
    if (from === to) return;
    if ((await read(to)).length) throw new Error('The destination already has queued messages.');
    if ((await read(to + '.draft')).length) throw new Error('The destination already has a message draft.');
    return { from, to, queue: (await read(from)).length > 0, draft: (await read(from + '.draft')).length > 0 };
  }

  static async assertDestination(userData: string, path: string, next: string): Promise<void> {
    await MessageQueue.moveFiles(userData, path, next);
  }

  /** Called after the editor has released its writer. */
  static async rename(userData: string, path: string, next: string): Promise<void> {
    const move = await MessageQueue.moveFiles(userData, path, next);
    if (!move) return;
    if (move.draft) await rename(move.from + '.draft', move.to + '.draft');
    try {
      if (move.queue) await rename(move.from, move.to);
    } catch (error) {
      if (move.draft) await rename(move.to + '.draft', move.from + '.draft');
      throw error;
    }
  }

  get head(): QueuedMessage | undefined { return this.messages[0]; }
  get size(): number { return this.messages.length; }
  get items(): QueuedMessage[] { return structuredClone(this.messages); }
  get paused(): QueuePause | undefined { return this.authorized ? undefined : this.reason; }

  // Edits and dispatch compete for the same head. Do not publish a change until the replacement succeeded.
  private serial<T>(work: () => Promise<T> | T): Promise<T> {
    const result = this.pending.then(work);
    this.pending = result.then(() => {}, () => {});
    return result;
  }

  private async replace(items: QueuedMessage[], reason: QueuePause | undefined): Promise<void> {
    await save(this.file, items);
    if (items[0] !== this.authorized) this.authorized = undefined;
    this.messages = items;
    this.reason = items.length ? reason : undefined;
  }

  pause(reason: QueuePause): Promise<void> {
    return this.serial(() => {
      this.authorized = undefined;
      if (this.messages.length) this.reason = reason;
    });
  }

  /** Claim one existing message without granting permission for the paused backlog. */
  sendNow(id: string, check: (item: QueuedMessage) => void, append?: (text: string) => Promise<boolean>): Promise<void> {
    return this.serial(async () => {
      const item = this.messages.find(message => message.id === id);
      if (!item) throw new Error('This queued message is no longer available.');
      check(item);
      const rest = this.messages.filter(message => message !== item);
      if (!append) {
        await this.replace([item, ...rest], this.reason);
        if (this.reason) this.authorized = item;
        return;
      }
      // Persist the claim before an external agent can accept it. Never replay an uncertain delivery.
      const before = this.messages;
      const reason = this.reason;
      await this.replace(rest, reason);
      try {
        if (await append(item.text)) return;
      } catch (error) {
        await this.replace(before, 'failed');
        throw error;
      }
      await this.replace(before, reason);
      throw new Error('The agent could not take this message. It remains queued.');
    });
  }

  change(input: Exclude<QueueAction, { type: 'sendNow' }>): Promise<void> {
    const action = structuredClone(input);
    return this.serial(async () => {
      const items = this.messages.slice();
      if (action.type === 'pause' || action.type === 'resume') {
        if (action.type === 'pause' && action.id !== undefined) {
          if (!items.some(item => item.id === action.id)) throw new Error('This queued message is no longer available.');
          if (this.paused) return;
        }
        if (action.type === 'resume' && action.onlyManual && this.paused !== 'manual') return;
        this.authorized = undefined;
        this.reason = items.length && action.type === 'pause' ? 'manual' : undefined;
        return;
      }
      if ('message' in action) {
        const message = { ...action.message, id: randomUUID() };
        if (action.type === 'interrupt') {
          await this.replace([message, ...items], this.reason);
          if (this.reason) this.authorized = message;
          return;
        }
        return this.replace([...items, message], this.reason);
      }
      if (!('id' in action)) throw new Error('This queued message is no longer available.');
      const index = items.findIndex(item => item.id === action.id);
      if (index < 0) throw new Error('This queued message is no longer available.');
      const item = items[index]!;
      if (action.type === 'edit') {
        if (!action.text.trim() && !item.marks.length && !item.refs.length) throw new Error('Write a message first.');
        items[index] = { ...item, text: action.text };
      } else {
        items.splice(index, 1);
        if (action.type !== 'remove') {
          const to = action.type === 'move' ? action.index : 0;
          if (!Number.isInteger(to) || to < 0 || to > items.length) throw new Error('Choose a position in the queue.');
          items.splice(to, 0, item);
        }
      }
      await this.replace(items, this.reason);
    });
  }

  take(id: string): Promise<QueuedMessage | undefined> {
    return this.serial(async () => {
      const first = this.messages[0];
      if (this.paused || !first || first.id !== id) return;
      await this.replace(this.messages.slice(1), this.reason);
      return first;
    });
  }

  /** Only for a rejected start, never for an already delivered turn. */
  restore(item: QueuedMessage, reason: QueuePause): Promise<void> {
    const message = structuredClone(item);
    return this.serial(() => {
      if (this.messages.some(other => other.id === message.id)) return;
      return this.replace([message, ...this.messages], reason);
    });
  }
}
