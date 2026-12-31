import type { Call, MessageParam } from '@openmotionhq/harness';

const header = '<film-creative>\nFor this turn only. Follow the linked playbook where it specifies a method.\n';

/** One synchronous read per turn, shared by all tool calls in that turn. */
export function creativeReader(load: () => string) {
  let read = false;
  return {
    read() {
      if (read) return 'Already read this turn. Use the existing creative guidance.';
      const body = load().replaceAll('\r\n', '\n').trim();
      if (!body.startsWith('# Film Creative\n') || body.includes('\uFFFD')) throw new Error('Invalid Film Creative guide.');
      read = true;
      return header + body + '\n</film-creative>';
    },
    reset() { read = false; },
  };
}

type Block = Exclude<Extract<MessageParam, { role: 'user' }>['content'], string>[number];
function guide(block: Block) {
  return block.type === 'tool_result' && typeof block.content === 'string' && block.content.startsWith(header);
}

export function containsCreative(messages: MessageParam[]) {
  return messages.some(m => m.role === 'user' && Array.isArray(m.content) && m.content.some(guide));
}

/** Snapshot prior blocks before appending the turn. Never change saved messages or tool IDs. */
export function withoutPastCreative(history: MessageParam[], call: Call): Call {
  const past = new Set<Block>();
  for (const m of history) {
    if (m.role !== 'user' || !Array.isArray(m.content)) continue;
    m.content.forEach((b, i) => {
      // Older Studio versions appended the guide as a separate text block after the request.
      if (guide(b) || (i > 0 && b.type === 'text' && b.text.startsWith(header) && b.text.endsWith('</film-creative>'))) past.add(b);
    });
  }
  if (!past.size) return call;
  const expired = '[Creative guide expired. Reassess this turn.]';
  return (messages, ...args) => call(messages.map(m => {
    if (m.role !== 'user' || !Array.isArray(m.content) || !m.content.some(b => past.has(b))) return m;
    return { ...m, content: m.content.map(b => {
      if (!past.has(b)) return b;
      if (b.type === 'tool_result') return { ...b, content: expired };
      return b.type === 'text' ? { ...b, text: expired } : b;
    }) };
  }), ...args);
}
