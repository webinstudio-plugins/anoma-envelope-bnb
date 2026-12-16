import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  Fingerprint,
  KeyRound,
  LockKeyhole,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react';
import type { WalletIdentity } from '../lib/anomaArmEngine';
import { CodeBlock, ErrorText, Title, useAddress } from './shared';

const stages = [
  [
    'Sender · 0x71C7…976F',
    'A public token transfer identifies the sending account. Anyone can look up its earlier transfers on BscScan.',
    'Select private notes',
    'ParametersDraftResolver selects enough shielded notes to cover the payment. Their private contents stay out of the public transfer history.',
  ],
  [
    'Exact amount · 450 USDC',
    'The token contract emits a Transfer event with the amount. A regular payment can reveal the size of a retainer.',
    'Spend once',
    'Each consumed note produces a nullifier. This digest prevents a second spend without publicly linking it back to the original note.',
  ],
  [
    'Recipient · 0xBb6a…AB3d',
    'The same event names the receiving address. Anyone can follow the link between the two accounts.',
    'Deliver an encrypted note',
    'The receiver’s encryptionPublicKey protects their new note. They can discover and read it using their own keys. A public EVM unwrap exposes its destination.',
  ],
  [
    'Linked balance history',
    'An observer can trace earlier payments and balances at those addresses, including recurring salary patterns.',
    'Return change privately',
    'The sender receives any change as a new shielded note. For a selective audit, they can share a specific payment record without disclosing their keyring.',
  ],
];
const keys = [
  ['authorityPubHex', 'Authority Public Key', 'Verifies authorization for action spends.', KeyRound],
  [
    'nullifierCommitmentHex',
    'Nullifier Key Commitment',
    'Binds spend rights without revealing the nullifier key (nk).',
    Fingerprint,
  ],
  [
    'discoveryPubHex',
    'Discovery Public Key',
    'Helps a recipient scan for private notes addressed to them.',
    ScanSearch,
  ],
  ['encryptionPubHex', 'Encryption Public Key', 'Encrypts note payloads for the recipient.', LockKeyhole],
] as const;

export default function PrivacyExplainerTab({
  sender,
  maya,
}: {
  sender: WalletIdentity;
  maya: WalletIdentity;
}) {
  const [step, setStep] = useState(0);
  const [address, setAddress] = useState(sender.payAddress);
  const report = useAddress(address);
  const bad = maya.payAddress.slice(0, -1) + (maya.payAddress.endsWith('A') ? 'B' : 'A');
  return (
    <div className="stack">
      <div className="card stack">
        <div className="between wrapRow">
          <h2>Who can see a payout?</h2>
          <div className="row">
            <button
              className="btn compact"
              onClick={() => setStep(step - 1)}
              disabled={!step}
              aria-label="Previous step"
            >
              <ArrowLeft />
            </button>
            <strong>Step {step + 1} of 4</strong>
            <button className="btn compact" onClick={() => setStep((step + 1) % 4)}>
              {step === 3 ? 'Restart' : 'Next step'}
              <ArrowRight />
            </button>
          </div>
        </div>
        <div className="columns compare" aria-live="polite">
          {[0, 2].map((offset) => (
            <div className="stack" key={offset}>
              <h3 className="row">
                {offset ? (
                  <>
                    <ShieldCheck />
                    AnomaPay shielded ARM action
                  </>
                ) : (
                  <>
                    <Eye />
                    Public BSC ERC-20 transfer
                  </>
                )}
              </h3>
              {stages.map((s, i) => (
                <button key={i} aria-pressed={step === i} onClick={() => setStep(i)}>
                  <span>{i + 1}</span>
                  {s[offset]}
                </button>
              ))}
              <p>{stages[step][offset + 1]}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="card stack">
        <Title icon={ScanSearch}>PayAddress anatomy</Title>
        <div className="row wrapRow">
          <button className="btn compact" onClick={() => setAddress(sender.payAddress)}>
            Load Sender PayAddress
          </button>
          <button className="btn compact" onClick={() => setAddress(maya.payAddress)}>
            Load Maya’s PayAddress
          </button>
          <button className="btn compact" onClick={() => setAddress(bad)}>
            Test Invalid Checksum
          </button>
        </div>
        <label>
          Inspect a 184-character PayAddress
          <textarea className="mono" value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <ErrorText>{report?.error}</ErrorText>
        {report?.valid && (
          <>
            <span className="valid">
              <CheckCircle2 />
              Valid checksum · {report.length} characters · 4 public keys
            </span>
            <div className="columns keys">
              {keys.map(([field, label, description, Icon]) => (
                <div key={field}>
                  <Icon />
                  <CodeBlock label={label} value={report[field]!} />
                  <p>{description}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
