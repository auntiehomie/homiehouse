import { signTypedData, SignTypedDataVersion } from "@metamask/eth-sig-util";
import { recoverTypedDataAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { eip712DomainType, typedDataV4Payload } from "@/lib/eip712";
import {
  NATIVE_ONBOARD_DOMAIN,
  NATIVE_ONBOARD_TYPES,
} from "@/lib/hypersnap-native";

const PRIVATE_KEY = `0x${"11".repeat(32)}` as const;
const account = privateKeyToAccount(PRIVATE_KEY);
const message = {
  custody: account.address.toLowerCase(),
  anchor_block_height: "12345",
  anchor_block_hash: `0x${"ab".repeat(32)}`,
  gate_commitment: `0x${"cd".repeat(32)}`,
};

// What MetaMask / Brave Wallet do with an eth_signTypedData_v4 request.
function walletSign(json: string): `0x${string}` {
  return signTypedData({
    privateKey: Buffer.from(PRIVATE_KEY.slice(2), "hex"),
    data: JSON.parse(json),
    version: SignTypedDataVersion.V4,
  }) as `0x${string}`;
}

async function serverAccepts(signature: `0x${string}`) {
  const signer = await recoverTypedDataAddress({
    domain: NATIVE_ONBOARD_DOMAIN,
    types: NATIVE_ONBOARD_TYPES,
    primaryType: "HyperNativeOnboard",
    message: {
      ...message,
      custody: message.custody as `0x${string}`,
      anchor_block_hash: message.anchor_block_hash as `0x${string}`,
      gate_commitment: message.gate_commitment as `0x${string}`,
      anchor_block_height: 12345n,
    },
    signature,
  });
  return signer.toLowerCase() === account.address.toLowerCase();
}

describe("eth_signTypedData_v4 payloads", () => {
  it("reproduces the bug: without EIP712Domain, MetaMask-style signatures fail server verification", async () => {
    const legacy = JSON.stringify({
      domain: NATIVE_ONBOARD_DOMAIN,
      types: NATIVE_ONBOARD_TYPES,
      primaryType: "HyperNativeOnboard",
      message,
    });
    expect(await serverAccepts(walletSign(legacy))).toBe(false);
  });

  it("signatures over typedDataV4Payload verify on the server", async () => {
    const payload = typedDataV4Payload({
      domain: NATIVE_ONBOARD_DOMAIN,
      types: NATIVE_ONBOARD_TYPES as unknown as Record<
        string,
        { name: string; type: string }[]
      >,
      primaryType: "HyperNativeOnboard",
      message,
    });
    expect(await serverAccepts(walletSign(payload))).toBe(true);
  });

  it("derives the domain type from the fields present, in canonical order, and serialises bigints", () => {
    expect(
      eip712DomainType({
        chainId: 10,
        name: "X",
        verifyingContract: "0x0000000000000000000000000000000000000001",
      }),
    ).toEqual([
      { name: "name", type: "string" },
      { name: "chainId", type: "uint256" },
      { name: "verifyingContract", type: "address" },
    ]);
    const json = typedDataV4Payload({
      domain: { name: "X", chainId: 10 },
      types: {
        EIP712Domain: [{ name: "wrong", type: "string" }],
        Thing: [{ name: "n", type: "uint256" }],
      },
      primaryType: "Thing",
      message: { n: 5n },
    });
    const parsed = JSON.parse(json);
    expect(parsed.types.EIP712Domain).toEqual([
      { name: "name", type: "string" },
      { name: "chainId", type: "uint256" },
    ]);
    expect(parsed.message.n).toBe("5");
  });
});
