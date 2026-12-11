/**
 * Build the JSON payload for `eth_signTypedData_v4`.
 *
 * viem (which verifies on the server) derives the `EIP712Domain` type from the
 * domain's fields when it is missing. MetaMask, Brave Wallet and other wallets
 * built on eth-sig-util instead treat a missing `EIP712Domain` as an empty
 * struct, so they hash a different domain and the signature recovers to some
 * other address. Always send the domain type explicitly so every wallet signs
 * the same digest the server checks.
 */

const DOMAIN_FIELDS = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "chainId", type: "uint256" },
  { name: "verifyingContract", type: "address" },
  { name: "salt", type: "bytes32" },
] as const;

type TypedField = { name: string; type: string };

export function eip712DomainType(
  domain: Record<string, unknown>,
): TypedField[] {
  return DOMAIN_FIELDS.filter(
    (field) => domain[field.name] !== undefined && domain[field.name] !== null,
  ).map((field) => ({ ...field }));
}

export function typedDataV4Payload(input: {
  domain: Record<string, unknown>;
  types: Record<string, readonly TypedField[]>;
  primaryType: string;
  message: Record<string, unknown>;
}): string {
  const { EIP712Domain: _ignored, ...rest } = input.types;
  void _ignored;
  return JSON.stringify(
    {
      types: { EIP712Domain: eip712DomainType(input.domain), ...rest },
      domain: input.domain,
      primaryType: input.primaryType,
      message: input.message,
    },
    (_key, value) => (typeof value === "bigint" ? value.toString() : value),
  );
}
