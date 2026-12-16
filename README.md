# AnomaEnvelope — Private Gifts & Shielded Payouts on BNB Smart Chain

> **BNB Privacy Hackathon · AnomaPay Track ($10,000 USD — "Onchain Privacy Made Easy")**  
> Built with the real Rust-WASM Anoma Resource Machine (`@anomaorg/anoma-app-sdk@2.0.1` + `@anomaorg/arm-bindings@2.0.0`), 100% client-side with zero server custody.

- **Live Demo:** https://anoma-envelope-bnb.pages.dev
- **AnomaPay App Handoff:** https://anomapay.app
- **Target Network:** BNB Smart Chain (Chain ID `56`) — `USDC`, `USDT`, `WBTC`, `XAUm`, `ETH`

---

## Why AnomaEnvelope?

Everyday crypto users should not have to expose their entire wallet net worth, salary history, or personal relationships on BscScan just to send a birthday gift, creator tip, or monthly contributor retainer.

**AnomaEnvelope** turns AnomaPay's shielded **Anoma Resource Machine (ARM)** primitives into an approachable, tactile consumer stationery experience:

1. **Shielded Gift Envelopes & Shareable `#gift=` Links**
   - Generate a 5-domain ARM `UserKeyring` (`authority`, `nullifier`, `discovery`, `encryption`, `storage`) directly in the browser via real Rust-WASM (`@anomaorg/anoma-app-sdk@2.0.1`).
   - Encode & validate real 184-character AnomaPay `PayAddress` strings (`getPayAddressFromKeyring` / `isValidPayAddress` / `decodePayAddress`).
   - Seal personal gift notes with AES-256-GCM passphrase encryption (`aesEncrypt` / `aesDecrypt`), share `#gift=...` links, decrypt with the shared gift code, export/restore encrypted keyring vault backups (`toUserKeyringJson` / `fromUserKeyringJson`), and hand off seamlessly to `https://anomapay.app`.
2. **Shielded Recurring Payroll & Multi-Recipient ARM Batch Compiler**
   - Compile genuine multi-recipient shielded payouts in-browser via real Rust-WASM `TransferLogic` → `ParametersDraftResolver` → `PayloadBuilder.withAuthorization()`.
   - Supports greedy UTXO note selection across multiple shielded vault notes, **mixed recipients in a single atomic ARM action** (shielded `AnomaAddress` outputs + public BNB Smart Chain `EvmAddress` unwraps), automatic private change return classified canonically via `getOwnedCreatedResources()`, real hex nullifier digests, real `AuthoritySignature`, and downloadable backend-ready `Parameters` JSON.
3. **Interactive Privacy Explainer & `PayAddress` Cryptographic Anatomy**
   - Plain-English side-by-side comparison of what a public BSC ERC-20 transfer exposes permanently on-chain vs. how AnomaPay shielded UTXO notes & nullifiers protect balances and social graphs.
   - Live 184-character `PayAddress` decoder displaying all 4 embedded ARM public keys (`authorityPublicKey`, `nullifierKeyCommitment`, `discoveryPublicKey`, `encryptionPublicKey`).
4. **Live BNB Smart Chain Telemetry & Honest Mainnet V1 Boundary**
   - Fetches live BNB Smart Chain Chain 56 block height, gas price (`eth_blockNumber` / `eth_gasPrice`), and live DefiLlama USD reference rates for all 5 AnomaPay BSC assets (`USDC`, `USDT`, `WBTC`, `XAUm`, `ETH`).
   - Transparently separates real client-side Rust-WASM ARM execution (100% live in this demo) from hosted Mainnet V1 sequencer/prover settlement (`https://anomapay.app`) — zero mocked transaction hashes.

---

## Architecture

```
Browser (Zero Server Custody)
 ├── @anomaorg/arm-bindings@2.0.0 (Rust-WASM ARM Engine)
 ├── @anomaorg/anoma-app-sdk@2.0.1
 │    ├── initSdk() / createUserKeyring() / createUserKeyringFromIkm()
 │    ├── getPayAddressFromKeyring() / isValidPayAddress() / decodePayAddress()
 │    ├── aesEncrypt() / aesDecrypt() / toUserKeyringJson() / fromUserKeyringJson()
 │    ├── TransferLogic.init() + TransferBuilder
 │    ├── ParametersDraftResolver (UTXO selection + mixed AnomaAddress/EvmAddress + auto change)
 │    ├── PayloadBuilder.withAuthorization() (ActionTree + Nullifiers + AuthoritySignature)
 │    └── getConsumedResources() / getCreatedResources() / getOwnedCreatedResources()
 └── Live BSC Mainnet Telemetry (bsc-dataseed.bnbchain.org + coins.llama.fi)
```

---

## SDK v2.0.1 Integration Notes

- `@anomaorg/anoma-app-sdk@2.0.1` exports `initSdk()` (wrapping `@anomaorg/arm-bindings` `initArmBindings`) rather than `initWasm()`.
- Vite requires `optimizeDeps: { exclude: ['@anomaorg/arm-bindings'] }` so the WASM binary is fetched cleanly at runtime without pre-bundling corruption.
- `TransferLogic.init(verifyingKey)` expects a 64-character hex verifying key without a leading `0x` prefix (`LEGACY_TRANSFER_LOGIC_REF.replace(/^0x/, '')`).
- Change notes returned to the sender are classified canonically via `getOwnedCreatedResources(created, senderPub.encryptionPublicKey)`.

---

## Local Development & Verification

```bash
cd web
npm install
npm test        # Runs 4/4 Vitest Rust-WASM ARM & AES-GCM integration tests
npm run build   # TypeScript strict check + Vite production bundle
npm run dev     # Start local dev server
```

## License

MIT — see [LICENSE](./LICENSE).
