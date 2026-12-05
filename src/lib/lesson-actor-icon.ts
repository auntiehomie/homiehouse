import type { AnimatedActor } from "./lesson-storyboard";

export type IconShape = Exclude<AnimatedActor["shape"], "bar">;

const HUMAN =
  /\b(holder|user|you|owner|attacker|scammer|thief|person|people|member|agent|friend|sender|recipient|buyer|seller|founder|citizen|creator|investor|trader)\b/i;

/**
 * Older saved storyboards only knew six generic shapes, so a wallet was often
 * drawn as a cube and private keys as a document. Pick the icon that matches
 * the actor's label, falling back to the declared shape.
 */
export function iconShapeFor(
  actor: Pick<AnimatedActor, "label" | "shape">,
): IconShape | "bar" {
  if (actor.shape === "bar") return "bar";
  const label = actor.label;
  if (actor.shape === "person" && HUMAN.test(label)) return "person";
  if (/wallet/i.test(label)) return "wallet";
  if (/recovery phrase|seed|mnemonic|\bphrase\b/i.test(label)) return "phrase";
  if (
    /private keys?|\bkeys?\b|signature|signing|authori(?:ty|ties|[sz])|permission|approv/i.test(
      label,
    )
  )
    return "key";
  if (/cold storage|vault|hardware|\block|password|savings/i.test(label))
    return "lock";
  if (/\bphone\b|\bapp\b|device|browser|extension/i.test(label)) return "phone";
  if (/network|\bnodes?\b|blockchain|validator|ledger|consensus/i.test(label))
    return "network";
  if (/proof|ownership|protect|secure|safe/i.test(label)) return "shield";
  if (
    /coins?|funds?|tokens?|\beth\b|\bbtc\b|money|assets?|balance|usdc|payment/i.test(
      label,
    )
  )
    return "coin";
  return actor.shape;
}
