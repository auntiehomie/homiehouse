/**
 * Static knowledge base for Ask Homie.
 * Each topic has keywords (for detection) and content (injected into the LLM context).
 * Keep entries concise — they go directly into the context window.
 */

/** Suggested starter questions for the UI */
export const SUGGESTED_QUESTIONS = [
  { label: 'What is Homiehouse?', topic: 'homiehouse' },
  { label: 'How do I get started?', topic: 'getting_started' },
  { label: 'How do L2s work?', topic: 'ethereum' },
  { label: 'What are ZK proofs?', topic: 'privacy' },
  { label: 'Explain decentralization', topic: 'decentralization' },
  { label: 'AI + Web3?', topic: 'ai' },
  { label: 'How does decentralized social work?', topic: 'decentralized_social' },
  { label: 'How does encryption protect messages?', topic: 'encryption' },
  { label: 'What is Base?', topic: 'ethereum' },
  { label: 'Self-custody explained', topic: 'privacy' },
  { label: 'What is Degen?', topic: 'crypto_culture' },
];
