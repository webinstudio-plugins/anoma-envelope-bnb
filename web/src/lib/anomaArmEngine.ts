import {
  initSdk,
  createUserKeyring,
  createUserKeyringFromIkm,
  getPayAddressFromKeyring,
  getUserPublicKeysFromKeyring,
  decodePayAddress,
  isValidPayAddress,
  TransferLogic,
  TransferBuilder,
  ParametersDraftResolver,
  PayloadBuilder,
  aesEncrypt,
  aesDecrypt,
  toUserKeyringJson,
  fromUserKeyringJson,
  LEGACY_TRANSFER_LOGIC_REF,
  getConsumedResources,
  getCreatedResources,
  getOwnedCreatedResources,
  type UserKeyring,
  type TokenRegistry,
  type SupportedChainConfig,
  type AppResource,
  type Parameters,
} from '@anomaorg/anoma-app-sdk';
import type { Address } from 'viem';

export const ANOMA_BSC_TOKENS: Array<{
  symbol: 'USDC' | 'USDT' | 'WBTC' | 'XAUm' | 'ETH';
  name: string;
  address: Address;
  decimals: number;
  fallbackUsd: number;
  coingeckoId: string;
}> = [
  {
    symbol: 'USDC',
    name: 'USD Coin (BNB Smart Chain)',
    address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
    decimals: 6,
    fallbackUsd: 1.0,
    coingeckoId: 'usd-coin',
  },
  {
    symbol: 'USDT',
    name: 'Tether USD (BNB Smart Chain)',
    address: '0x55d398326f99059fF775485246999027B3197955',
    decimals: 6,
    fallbackUsd: 1.0,
    coingeckoId: 'tether',
  },
  {
    symbol: 'WBTC',
    name: 'Wrapped BTC (BNB Smart Chain)',
    address: '0x0555E30da8f98308EdB960aa94C0Db47230d2B9c',
    decimals: 8,
    fallbackUsd: 88000,
    coingeckoId: 'wrapped-bitcoin',
  },
  {
    symbol: 'XAUm',
    name: 'Matrixdock Gold (BNB Smart Chain)',
    address: '0x236f8c0a61dA474dB21B693fB2ea7AAB0c803894',
    decimals: 6,
    fallbackUsd: 2680,
    coingeckoId: 'tether-gold',
  },
  {
    symbol: 'ETH',
    name: 'Binance-Peg Ethereum',
    address: '0x2170Ed0880ac9A755fd29B2688956BD959F933F8',
    decimals: 6,
    fallbackUsd: 3200,
    coingeckoId: 'ethereum',
  },
];

const FORWARDER_PLACEHOLDER: Address = '0x000000000000000000000000000000000000b5c1';
const VERIFYING_KEY_64 = LEGACY_TRANSFER_LOGIC_REF.replace(/^0x/, '');

let sdkReadyPromise: Promise<void> | null = null;

export async function ensureAnomaArmWasm(): Promise<void> {
  if (!sdkReadyPromise) {
    sdkReadyPromise = initSdk().then(() => undefined);
  }
  return sdkReadyPromise;
}

export function bytesToHex(bytes: Uint8Array): string {
  return (
    '0x' +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  );
}

export interface WalletIdentity {
  label: string;
  keyring: UserKeyring;
  payAddress: string;
  authorityPubHex: string;
  nullifierCommitmentHex: string;
  discoveryPubHex: string;
  encryptionPubHex: string;
}

export async function createShieldedIdentity(
  label: string,
  deterministicPassphrase?: string,
): Promise<WalletIdentity> {
  await ensureAnomaArmWasm();
  let keyring: UserKeyring;
  if (deterministicPassphrase && deterministicPassphrase.trim().length > 0) {
    const enc = new TextEncoder().encode(`anoma-envelope-v1:${deterministicPassphrase.trim()}`);
    const digest = await crypto.subtle.digest('SHA-256', enc);
    keyring = createUserKeyringFromIkm(new Uint8Array(digest), '');
  } else {
    keyring = createUserKeyring();
  }
  const payAddress = getPayAddressFromKeyring(keyring);
  const pub = getUserPublicKeysFromKeyring(keyring);
  return {
    label,
    keyring,
    payAddress,
    authorityPubHex: bytesToHex(pub.authorityPublicKey),
    nullifierCommitmentHex: bytesToHex(pub.nullifierKeyCommitment),
    discoveryPubHex: bytesToHex(pub.discoveryPublicKey),
    encryptionPubHex: bytesToHex(pub.encryptionPublicKey),
  };
}

export interface DecodedPayAddressReport {
  valid: boolean;
  length: number;
  authorityPubHex?: string;
  nullifierCommitmentHex?: string;
  discoveryPubHex?: string;
  encryptionPubHex?: string;
  error?: string;
}

export async function inspectPayAddress(address: string): Promise<DecodedPayAddressReport> {
  await ensureAnomaArmWasm();
  const trimmed = address.trim();
  if (!trimmed) {
    return { valid: false, length: 0, error: 'Enter an AnomaPay shielded PayAddress to decode.' };
  }
  const valid = isValidPayAddress(trimmed);
  if (!valid) {
    return {
      valid: false,
      length: trimmed.length,
      error: 'Checksum or byte-length mismatch (valid AnomaPay addresses encode 4 ARM public keys in Base64URL).',
    };
  }
  const decoded = decodePayAddress(trimmed);
  return {
    valid: true,
    length: trimmed.length,
    authorityPubHex: bytesToHex(decoded.authorityPublicKey),
    nullifierCommitmentHex: bytesToHex(decoded.nullifierKeyCommitment),
    discoveryPubHex: bytesToHex(decoded.discoveryPublicKey),
    encryptionPubHex: bytesToHex(decoded.encryptionPublicKey),
  };
}

export interface SealedGiftEnvelope {
  version: 1;
  network: 'BNB Smart Chain';
  senderLabel: string;
  recipientPayAddress: string;
  tokenSymbol: 'USDC' | 'USDT' | 'WBTC' | 'XAUm' | 'ETH';
  amountDisplay: string;
  encryptedMemoHex: string;
  createdAt: string;
  /** Optional demo unwrap key (only included when sender chooses shareable link mode) */
  envelopeUnlockKeyHex: string;
}

async function derivePassphraseKey(passphrase: string): Promise<Uint8Array<ArrayBuffer>> {
  const raw = new TextEncoder().encode(`anoma-gift-key:${passphrase}`);
  const hash = await crypto.subtle.digest('SHA-256', raw);
  return new Uint8Array(hash);
}

export async function sealGiftEnvelope(params: {
  sender: WalletIdentity;
  recipientPayAddress: string;
  tokenSymbol: 'USDC' | 'USDT' | 'WBTC' | 'XAUm' | 'ETH';
  amountDisplay: string;
  memoPlaintext: string;
  giftPassphrase?: string;
}): Promise<{ envelope: SealedGiftEnvelope; shareHash: string }> {
  await ensureAnomaArmWasm();
  if (!isValidPayAddress(params.recipientPayAddress.trim())) {
    throw new Error('Recipient must be a valid AnomaPay shielded PayAddress.');
  }
  const keyBytes =
    params.giftPassphrase && params.giftPassphrase.trim().length > 0
      ? await derivePassphraseKey(params.giftPassphrase.trim())
      : params.sender.keyring.storageKey;

  const encryptedMemoHex = await aesEncrypt(keyBytes, params.memoPlaintext.trim() || 'Shielded BNB Chain gift');
  const envelope: SealedGiftEnvelope = {
    version: 1,
    network: 'BNB Smart Chain',
    senderLabel: params.sender.label,
    recipientPayAddress: params.recipientPayAddress.trim(),
    tokenSymbol: params.tokenSymbol,
    amountDisplay: params.amountDisplay,
    encryptedMemoHex,
    createdAt: new Date().toISOString(),
    envelopeUnlockKeyHex:
      params.giftPassphrase && params.giftPassphrase.trim().length > 0
        ? 'PASSPHRASE_PROTECTED'
        : bytesToHex(keyBytes),
  };
  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(envelope))));
  return { envelope, shareHash: `#gift=${encoded}` };
}

export async function openGiftEnvelope(
  envelope: SealedGiftEnvelope,
  passphrase?: string,
): Promise<string> {
  await ensureAnomaArmWasm();
  let keyBytes: Uint8Array<ArrayBuffer>;
  if (envelope.envelopeUnlockKeyHex === 'PASSPHRASE_PROTECTED') {
    if (!passphrase || !passphrase.trim()) {
      throw new Error('This gift envelope is passphrase-protected. Enter the shared gift code to decrypt.');
    }
    keyBytes = await derivePassphraseKey(passphrase.trim());
  } else {
    const clean = envelope.envelopeUnlockKeyHex.replace(/^0x/, '');
    const arr = new Uint8Array(clean.length / 2);
    for (let i = 0; i < arr.length; i++) {
      arr[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    keyBytes = arr;
  }
  return aesDecrypt(keyBytes, envelope.encryptedMemoHex);
}

export async function exportEncryptedKeyringVault(
  keyring: UserKeyring,
  passphrase: string,
): Promise<string> {
  await ensureAnomaArmWasm();
  const key = await derivePassphraseKey(passphrase);
  const json = toUserKeyringJson(keyring);
  return aesEncrypt(key, JSON.stringify(json));
}

export async function verifyEncryptedKeyringVault(
  encryptedHex: string,
  passphrase: string,
): Promise<{ payAddress: string; restored: boolean }> {
  await ensureAnomaArmWasm();
  const key = await derivePassphraseKey(passphrase);
  const plain = await aesDecrypt(key, encryptedHex);
  const parsed = JSON.parse(plain);
  const restoredKeyring = fromUserKeyringJson(parsed);
  return {
    payAddress: getPayAddressFromKeyring(restoredKeyring),
    restored: true,
  };
}

export interface PayoutRecipientInput {
  id: string;
  label: string;
  mode: 'AnomaAddress' | 'EvmAddress';
  address: string;
  amountHuman: number;
  cadence: 'One-Time Gift' | 'Monthly Payroll' | 'Weekly Retainer';
}

export interface CompiledArmBatchResult {
  tokenSymbol: string;
  vaultNotesHuman: number[];
  totalInputHuman: number;
  totalSentHuman: number;
  changeReturnedHuman: number;
  consumedCount: number;
  createdCount: number;
  shieldedOutputsCount: number;
  evmUnwrapOutputsCount: number;
  nullifiersHex: string[];
  authoritySignatureHex: string;
  logicVerifyingKey: string;
  compileLatencyMs: number;
  notesSummary: Array<{
    kind: 'CONSUMED' | 'CREATED_SHIELDED' | 'CREATED_BSC_UNWRAP' | 'CREATED_CHANGE';
    quantityFormatted: string;
    logicRef: string;
    labelRef: string;
    nonce: string;
    isEphemeral: boolean;
  }>;
  parametersJson: string;
}

function serializeBigIntJson(obj: unknown): string {
  return JSON.stringify(
    obj,
    (_k, v) => (typeof v === 'bigint' ? v.toString() : v),
    2,
  );
}

/**
 * Compiles a real multi-recipient Anoma Resource Machine (ARM) shielded payout
 * directly in browser/Node Rust-WASM via `@anomaorg/anoma-app-sdk@2.0.1`:
 *  - Mints sender's shielded UTXO notes (e.g. 600 + 400 USDC)
 *  - Runs `ParametersDraftResolver` for greedy UTXO selection + auto change note
 *  - Supports mixed shielded `AnomaAddress` AND public BSC `EvmAddress` unwrap outputs
 *  - Signs the real ARM `ActionTree` with `PayloadBuilder.withAuthorization()`
 */
export async function compileRealArmShieldedBatch(params: {
  sender: WalletIdentity;
  tokenSymbol: 'USDC' | 'USDT' | 'WBTC' | 'XAUm' | 'ETH';
  vaultNotesHuman: number[];
  recipients: PayoutRecipientInput[];
}): Promise<CompiledArmBatchResult> {
  const t0 = performance.now();
  await ensureAnomaArmWasm();

  const tok = ANOMA_BSC_TOKENS.find((t) => t.symbol === params.tokenSymbol) ?? ANOMA_BSC_TOKENS[0];
  const scale = 10 ** tok.decimals;
  const toUnits = (v: number) => BigInt(Math.max(1, Math.round(v * scale)));

  const totalInputHuman = params.vaultNotesHuman.reduce((a, b) => a + b, 0);
  const totalSentHuman = params.recipients.reduce((a, r) => a + r.amountHuman, 0);
  if (params.recipients.length === 0) {
    throw new Error('Add at least one recipient to compile an ARM shielded payout.');
  }
  if (totalSentHuman > totalInputHuman + 1e-9) {
    throw new Error(
      `Total payout (${totalSentHuman.toFixed(2)} ${tok.symbol}) exceeds shielded vault notes (${totalInputHuman.toFixed(2)} ${tok.symbol}).`,
    );
  }

  const logic = await TransferLogic.init(VERIFYING_KEY_64);
  const builder = new TransferBuilder(logic);
  const senderPub = getUserPublicKeysFromKeyring(params.sender.keyring);

  const appResources: AppResource[] = params.vaultNotesHuman.map((amt) => {
    const note = logic.createTransferResource({
      forwarderAddress: FORWARDER_PLACEHOLDER,
      quantity: toUnits(amt),
      receiverPublicKeys: senderPub,
      token: tok.address,
    });
    return {
      ...note.encode(),
      chainId: 56,
      network: 'bnb',
      erc20TokenAddress: tok.address,
      forwarder: FORWARDER_PLACEHOLDER,
    };
  });

  const tokReg: TokenRegistry = {
    address: tok.address,
    decimals: tok.decimals,
    name: tok.name,
    symbol: tok.symbol,
    network: 'bnb',
    feeEnabled: true,
  };
  const feeKeys = getUserPublicKeysFromKeyring(createUserKeyring());
  const chainCfg: SupportedChainConfig = {
    chainId: 56,
    enabled: true,
    testnet: false,
    protocolAdapterAddress: '0x000000000000000000000000000000000000a001',
    transferLogicVerifyingKey: VERIFYING_KEY_64,
    forwarderAddress: FORWARDER_PLACEHOLDER,
    percentageFee: 0,
    baseFee: 0,
    resourceFee: 0,
    genericCallForwarderAddress: '0x000000000000000000000000000000000000a002',
    genericCallLogicVerifyingKey: VERIFYING_KEY_64,
    network: 'bnb',
    networkName: 'BNB Smart Chain',
    tokens: [tokReg],
    feePublicKeys: feeKeys,
    explorerUrl: 'https://bscscan.com',
  };

  const resolver = new ParametersDraftResolver(
    builder,
    senderPub,
    params.sender.keyring.nullifierKeyPair.nk,
    chainCfg,
  );

  for (const r of params.recipients) {
    if (r.mode === 'AnomaAddress') {
      if (!isValidPayAddress(r.address.trim())) {
        throw new Error(`Recipient "${r.label}" has an invalid AnomaPay shielded PayAddress.`);
      }
      resolver.addReceiver({
        type: 'AnomaAddress',
        userPublicKeys: decodePayAddress(r.address.trim()),
        token: tokReg,
        quantity: toUnits(r.amountHuman),
      });
    } else {
      if (!/^0x[0-9a-fA-F]{40}$/.test(r.address.trim())) {
        throw new Error(`Recipient "${r.label}" must have a valid 0x BNB Smart Chain EVM address.`);
      }
      resolver.addReceiver({
        type: 'EvmAddress',
        address: r.address.trim() as Address,
        token: tokReg,
        quantity: toUnits(r.amountHuman),
      });
    }
  }

  const resolved = resolver.build(appResources);
  const payloadBuilder = new PayloadBuilder(resolved).withAuthorization(
    params.sender.keyring.authorityKeyPair.privateKey,
  );
  const builtParams: Parameters = payloadBuilder.build();

  const consumed = getConsumedResources(builtParams);
  const created = getCreatedResources(builtParams);
  const nullifiersHex = payloadBuilder.nullifiers.map((n) => `0x${n.toHex()}`);

  const sigObj = payloadBuilder.authorizationSignature as unknown as {
    toHex?: () => string;
    toBytes?: () => Uint8Array;
  };
  const authoritySignatureHex = sigObj?.toHex
    ? `0x${sigObj.toHex()}`
    : sigObj?.toBytes
      ? bytesToHex(sigObj.toBytes())
      : '0x(authorized)';

  let shieldedOutputsCount = 0;
  let evmUnwrapOutputsCount = 0;
  const ownedChangeSet = new Set(getOwnedCreatedResources(created, senderPub.encryptionPublicKey));

  const notesSummary: CompiledArmBatchResult['notesSummary'] = [];

  for (const c of consumed) {
    const qty = Number(BigInt(c.resource.quantity)) / scale;
    notesSummary.push({
      kind: 'CONSUMED',
      quantityFormatted: `${qty.toFixed(tok.decimals === 8 ? 4 : 2)} ${tok.symbol}`,
      logicRef: String(c.resource.logicRef),
      labelRef: String(c.resource.labelRef),
      nonce: String(c.resource.nonce),
      isEphemeral: Boolean(c.resource.isEphemeral),
    });
  }

  for (const cr of created) {
    const qty = Number(BigInt(cr.resource.quantity)) / scale;
    const isUnwrap = Boolean(cr.witnessData.TokenTransferEphemeralUnwrap);
    const isChange = !isUnwrap && ownedChangeSet.has(cr);
    if (isUnwrap) evmUnwrapOutputsCount++;
    else if (!isChange) shieldedOutputsCount++;

    notesSummary.push({
      kind: isUnwrap ? 'CREATED_BSC_UNWRAP' : isChange ? 'CREATED_CHANGE' : 'CREATED_SHIELDED',
      quantityFormatted: `${qty.toFixed(tok.decimals === 8 ? 4 : 2)} ${tok.symbol}`,
      logicRef: String(cr.resource.logicRef),
      labelRef: String(cr.resource.labelRef),
      nonce: String(cr.resource.nonce),
      isEphemeral: Boolean(cr.resource.isEphemeral),
    });
  }

  return {
    tokenSymbol: tok.symbol,
    vaultNotesHuman: params.vaultNotesHuman,
    totalInputHuman,
    totalSentHuman,
    changeReturnedHuman: Math.max(0, Number((totalInputHuman - totalSentHuman).toFixed(6))),
    consumedCount: consumed.length,
    createdCount: created.length,
    shieldedOutputsCount,
    evmUnwrapOutputsCount,
    nullifiersHex,
    authoritySignatureHex,
    logicVerifyingKey: `0x${VERIFYING_KEY_64}`,
    compileLatencyMs: Math.round(performance.now() - t0),
    notesSummary,
    parametersJson: serializeBigIntJson(builtParams),
  };
}
