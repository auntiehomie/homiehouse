/**
 * "@thehomie forget me" / "@thehomie remember me": the bot's memory opt-out.
 * Only short, explicit commands count, so a question that merely contains
 * "remember me" is still answered normally.
 */
export function memoryCommand(text: string): 'forget' | 'remember' | null {
  const clean = text.trim().replace(/\s+/g, ' ').replace(/[.!?]+$/, '').toLowerCase();
  if (/^(?:please\s+)?(?:forget me|forget about me|stop remembering me|delete (?:my|what you know about me)(?: data| memory)?)$/.test(clean)) return 'forget';
  if (/^(?:please\s+)?(?:remember me|you can remember me|start remembering me)$/.test(clean)) return 'remember';
  return null;
}
