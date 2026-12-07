import type { AnimatedActor } from "./lesson-storyboard";

export type IconShape = Exclude<AnimatedActor["shape"], "bar">;

/**
 * Bars only make sense for something measured. A bar labeled "Coordination"
 * reads as a blank block, so non-quantities get a picture instead.
 */
const QUANTITY =
  /\b(costs?|price|fees?|rates?|percent(age)?|amount|supply|volume|yield|apy|apr|returns?|budget|counts?|number|totals?|turnout|growth|value|tvl|share|level|score|odds|time|speed|size|gas|spend(ing)?|balance|debt|losses?|gains?|profit|revenue|demand|quorum|threshold|participation|power)\b|%/i;

export function isQuantityLabel(label: string): boolean {
  return QUANTITY.test(label);
}

/** Draw this actor as a growing bar (a measured amount) or as an icon. */
export function drawsAsBar(
  actor: Pick<AnimatedActor, "label" | "shape">,
): boolean {
  return (
    actor.shape === "bar" &&
    isQuantityLabel(actor.label) &&
    // A chart is a picture of prices over time, not one measured amount.
    !/\b(charts?|graphs?|candles?|candlesticks?)\b/i.test(actor.label)
  );
}

const HUMAN =
  /\b(holder|user|you|owner|attacker|scammer|thief|person|member|friend|sender|recipient|buyer|seller|founder|citizen|creator|investor|trader|voter|delegate|signer|leader|admin|operator|developer|builder|accountant|auditor|investigator|inspector|analyst|banker|lender|borrower|customer|client|employee|manager|lawyer|regulator|officer)\b/i;

/** Label patterns in priority order: the first match wins. */
const RULES: Array<[RegExp, IconShape]> = [
  [/wallet/i, "wallet"],
  [/recovery phrase|seed|mnemonic|\bphrase\b/i, "phrase"],
  [
    /multi-?sig|threshold sign|co-?sign|\bsigners\b|m-of-n|\d+[- ]of[- ]\d+/i,
    "multisig",
  ],
  [
    /\b(vot(e|es|ing|ers?)|ballots?|elections?|polls?|referend(um|a)|proposals?)\b/i,
    "ballot",
  ],
  [
    /(token|coin|share|stake|equity|asset)s?[ -](owner|holder)|ownership|\bowns?\b|\bstak(e|es|ing|ers?)\b/i,
    "ownership",
  ],
  [
    /coordinat|collaborat|cooperat|agreement|partnership|alliance|together|trust between/i,
    "link",
  ],
  [
    /\b(scams?|scammers?|phishing|attacks?|attackers?|threats?|risks?|warning|exploits?|hacks?|hackers?|fraud|danger|drain(er)?s?)\b/i,
    "warning",
  ],
  [
    /\b(liabilit(y|ies)|debts?|obligations?|loans?|ious?|bills?|invoices?|owed|owing|borrow(ed|ing)?|arrears)\b/i,
    "bill",
  ],
  [
    /\b(audits?|investigat\w*|inspect(ion|ions|ing)?|reviews?|reviewing|forensics?|scans?|scanning|search(es|ing)?|due diligence|analysis|analy[sz]e|analy[sz]ing|block explorer|explorer)\b/i,
    "search",
  ],
  [
    /\b(charts?|graphs?|price (feeds?|history|action|movements?)|market (data|prices?)|candles?|candlesticks?|trends?|analytics)\b/i,
    "chart",
  ],
  [/\b(ai|agents?|bots?|assistants?|llms?|automation)\b/i, "agent"],
  [/treasury|vault|reserves?|safe\b|cold storage|escrow/i, "vault"],
  [
    /govern|rules?\b|charter|constitution|\blaws?\b|policy|policies|courts?|enforce|regulat|jurisdiction/i,
    "gavel",
  ],
  [
    /\b(nations?|countr(y|ies)|states?|territor(y|ies)|borders?|global|world|diaspora|land)\b/i,
    "globe",
  ],
  [
    /\b(communit(y|ies)|members|citizens|users|holders|people|crowd|public|society|societies|daos?|groups?|team|audience|population)\b/i,
    "people",
  ],
  [
    /private keys?|\bkeys?\b|signatures?|signing|authori(?:ty|ties|[sz])|permissions?|approv/i,
    "key",
  ],
  [/\block(ed|s)?\b|password|access control/i, "lock"],
  [/\bphone\b|\bapps?\b|device|browser|extension/i, "phone"],
  [
    /^(?![\s\S]*\b(?:git|code|repo|repository|commit|merge)\b)[\s\S]*\b(branch(es)?|offices?|shops?|storefronts?|headquarters|hq|buildings?|outlets?|franchises?|premises)\b/i,
    "building",
  ],
  [/\b(api|server|service|endpoint|http|cloud|infrastructure)\b/i, "server"],
  [
    /\b(time|deadline|delay|timelock|wait(ing)?|clock|schedule|duration|period)\b/i,
    "clock",
  ],
  [
    /decentraliz|network|\bnodes?\b|blockchain|validators?|ledger|consensus|peer/i,
    "network",
  ],
  [/proof|protect|secur|safety|verif|guard/i, "shield"],
  [
    /coins?|funds?|tokens?|\beth\b|\bbtc\b|money|assets?|balance|usdc|payments?|cash|dollars?|rewards?/i,
    "coin",
  ],
  [
    /contracts?|documents?|records?|reports?|docs?|whitepaper|terms|receipts?|invoices?/i,
    "document",
  ],
];

/**
 * Pick the picture that matches what the actor is called. Saved storyboards
 * often used generic shapes (a cube for a wallet, a bar for "Coordination"),
 * so the label wins over the declared shape; the declared shape is the fallback.
 */
export function iconShapeFor(
  actor: Pick<AnimatedActor, "label" | "shape">,
): IconShape | "bar" {
  if (drawsAsBar(actor)) return "bar";
  const label = actor.label;
  // A label that ends in a job or role ("Forensic Accountant", "Loan
  // Officer") names a person, whatever shape the plan declared.
  const headNoun = label.trim().split(/\s+/).at(-1) ?? "";
  const namesPerson =
    /^(accountants?|auditors?|investigators?|inspectors?|analysts?|bankers?|lenders?|borrowers?|customers?|clients?|employees?|managers?|lawyers?|officers?)$/i.test(
      headNoun,
    );
  if (
    (actor.shape === "person" || namesPerson) &&
    HUMAN.test(label) &&
    !/(token|coin|share|stake)s?[ -](owner|holder)/i.test(label)
  ) {
    // People stay people unless the label says what kind ("Token Holder", "Voter").
    if (/\bvoters?\b/i.test(label)) return "ballot";
    if (/\bsigners?\b/i.test(label)) return "multisig";
    if (/attacker|scammer|thief|hacker/i.test(label)) return "warning";
    return "person";
  }
  for (const [pattern, shape] of RULES) if (pattern.test(label)) return shape;
  if (HUMAN.test(label)) return "person";
  return actor.shape === "bar" ? "spark" : actor.shape;
}
