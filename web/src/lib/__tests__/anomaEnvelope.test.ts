import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  compileRealArmShieldedBatch,
  createShieldedIdentity,
  exportEncryptedKeyringVault,
  inspectPayAddress,
  openGiftEnvelope,
  sealGiftEnvelope,
  verifyEncryptedKeyringVault,
} from '../anomaArmEngine';

beforeAll(() => {
  // Node test shim so @anomaorg/arm-bindings fetch(file://...wasm) resolves locally
  const wasmPath = resolve(
    process.cwd(),
    'node_modules/@anomaorg/arm-bindings/generated/web/wasm-bindgen/index_bg.wasm',
  );
  const wasmBytes = readFileSync(wasmPath);
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('.wasm')) {
      return new Response(wasmBytes, { headers: { 'content-type': 'application/wasm' } });
    }
    return origFetch(input, init);
  }) as typeof fetch;
});

describe('AnomaEnvelope — Real @anomaorg/anoma-app-sdk v2.0.1 ARM WASM Engine', () => {
  it('derives deterministic 4-key ARM identity and decodes 184-char PayAddress', async () => {
    const a1 = await createShieldedIdentity('Alice', 'bnb-privacy-seed-2026');
    const a2 = await createShieldedIdentity('Alice', 'bnb-privacy-seed-2026');
    expect(a1.payAddress).toBe(a2.payAddress);
    expect(a1.payAddress.length).toBeGreaterThanOrEqual(170);

    const decoded = await inspectPayAddress(a1.payAddress);
    expect(decoded.valid).toBe(true);
    expect(decoded.authorityPubHex).toBe(a1.authorityPubHex);
    expect(decoded.nullifierCommitmentHex).toBe(a1.nullifierCommitmentHex);

    const bad = await inspectPayAddress('not-a-valid-anomapay-address');
    expect(bad.valid).toBe(false);
  });

  it('seals & opens AES-256-GCM passphrase-protected gift envelopes', async () => {
    const sender = await createShieldedIdentity('Sender');
    const recipient = await createShieldedIdentity('Recipient');
    const { envelope, shareHash } = await sealGiftEnvelope({
      sender,
      recipientPayAddress: recipient.payAddress,
      tokenSymbol: 'USDC',
      amountDisplay: '150.00',
      memoPlaintext: 'Happy anniversary — private BSC transfer via AnomaPay!',
      giftPassphrase: 'lotus-2026',
    });
    expect(shareHash.startsWith('#gift=')).toBe(true);
    expect(envelope.envelopeUnlockKeyHex).toBe('PASSPHRASE_PROTECTED');

    const opened = await openGiftEnvelope(envelope, 'lotus-2026');
    expect(opened).toBe('Happy anniversary — private BSC transfer via AnomaPay!');
    await expect(openGiftEnvelope(envelope, 'wrong-code')).rejects.toThrow();
  });

  it('exports & restores AES-GCM encrypted 5-domain ARM keyring vault', async () => {
    const alice = await createShieldedIdentity('Treasury');
    const cipher = await exportEncryptedKeyringVault(alice.keyring, 'vault-pass-99');
    const check = await verifyEncryptedKeyringVault(cipher, 'vault-pass-99');
    expect(check.restored).toBe(true);
    expect(check.payAddress).toBe(alice.payAddress);
  });

  it('compiles a real multi-recipient ARM batch (2 shielded + 1 BSC unwrap + auto change + AuthoritySignature)', async () => {
    const alice = await createShieldedIdentity('Alice');
    const bob = await createShieldedIdentity('Bob');
    const carol = await createShieldedIdentity('Carol');

    const res = await compileRealArmShieldedBatch({
      sender: alice,
      tokenSymbol: 'USDC',
      vaultNotesHuman: [600, 400],
      recipients: [
        {
          id: 'r1',
          label: 'Bob (Shielded)',
          mode: 'AnomaAddress',
          address: bob.payAddress,
          amountHuman: 450,
          cadence: 'Monthly Payroll',
        },
        {
          id: 'r2',
          label: 'Carol (Shielded Gift)',
          mode: 'AnomaAddress',
          address: carol.payAddress,
          amountHuman: 275,
          cadence: 'One-Time Gift',
        },
        {
          id: 'r3',
          label: 'Vendor (BSC Unwrap)',
          mode: 'EvmAddress',
          address: '0xBb6aE7D0eeE10c7DFA0253924ea44CaF9015AB3d',
          amountHuman: 125,
          cadence: 'Weekly Retainer',
        },
      ],
    });

    expect(res.consumedCount).toBe(2);
    expect(res.createdCount).toBe(4);
    expect(res.shieldedOutputsCount).toBe(2);
    expect(res.evmUnwrapOutputsCount).toBe(1);
    expect(res.changeReturnedHuman).toBe(150);
    expect(res.nullifiersHex).toHaveLength(2);
    expect(res.authoritySignatureHex.startsWith('0x')).toBe(true);
    expect(JSON.parse(res.parametersJson).resources).toHaveLength(6);
  });
});
