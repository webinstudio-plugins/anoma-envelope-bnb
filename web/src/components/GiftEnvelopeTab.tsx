import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Eye,
  Gift,
  LockKeyhole,
  MailOpen,
  PenLine,
  ShieldCheck,
} from 'lucide-react';
import {
  ANOMA_BSC_TOKENS,
  bytesToHex,
  createShieldedIdentity,
  inspectPayAddress,
  openGiftEnvelope,
  sealGiftEnvelope,
  type SealedGiftEnvelope,
  type WalletIdentity,
} from '../lib/anomaArmEngine';
import type { BscMainnetTelemetry } from '../lib/bscTelemetry';
import {
  AssetPicker,
  CodeBlock,
  CopyButton,
  ErrorText,
  focusResult,
  isEstimate,
  quote,
  short,
  Title,
  token,
  usd,
  useAddress,
  validAmount,
  WaxSealMark,
  type Asset,
} from './shared';

type Gift = { envelope: SealedGiftEnvelope; shareHash: string; fingerprint: string };
type Props = { sender: WalletIdentity; maya: WalletIdentity; data?: BscMainnetTelemetry; hash: string };
const protectedKey = 'PASSPHRASE_PROTECTED';

async function fingerprint(envelope: SealedGiftEnvelope) {
  const hex = envelope.encryptedMemoHex.replace(/^0x/, '');
  const bytes = Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16));
  return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}

async function readGift(hash: string): Promise<Gift> {
  if (hash.length > 64000) throw Error();
  const raw = atob(decodeURIComponent(hash.slice(6)));
  const envelope = JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))),
  );
  if (
    envelope?.version !== 1 ||
    envelope.network !== 'BNB Smart Chain' ||
    !ANOMA_BSC_TOKENS.some((t) => t.symbol === envelope.tokenSymbol) ||
    typeof envelope.amountDisplay !== 'string' ||
    !validAmount(envelope.amountDisplay, envelope.tokenSymbol) ||
    typeof envelope.encryptedMemoHex !== 'string' ||
    !/^(0x)?([a-f\d]{2}){28,}$/i.test(envelope.encryptedMemoHex) ||
    typeof envelope.envelopeUnlockKeyHex !== 'string' ||
    (envelope.envelopeUnlockKeyHex !== protectedKey &&
      !/^0x[a-f\d]{64}$/i.test(envelope.envelopeUnlockKeyHex)) ||
    typeof envelope.recipientPayAddress !== 'string' ||
    !(await inspectPayAddress(envelope.recipientPayAddress)).valid
  )
    throw Error();
  return { envelope, shareHash: hash, fingerprint: await fingerprint(envelope) };
}

function Postage() {
  return (
    <svg className="postage" viewBox="0 0 140 84" aria-hidden="true">
      <g transform="translate(78 6) rotate(7 28 35)">
        <rect width="56" height="68" fill="#d77860" stroke="#fff9ed" strokeWidth="5" strokeDasharray="2 4" />
        <rect x="6" y="6" width="44" height="56" fill="none" stroke="#fff5da" />
        <g stroke="#fff5da" fill="none" strokeWidth="1.6">
          <path d="M19 56Q34 39 27 20M28 45Q15 43 14 31Q26 34 28 45M29 37Q30 25 43 25Q39 36 29 37M29 30Q16 25 19 14Q29 17 29 30M26 50Q34 39 42 41Q35 51 26 50" />
        </g>
      </g>
      <g stroke="#785744" fill="none" opacity=".63">
        <circle cx="67" cy="49" r="25" />
        <circle cx="67" cy="49" r="21" />
        {[36, 42, 48, 54, 60].map((y) => (
          <path d={'M0 ' + y + ' q12 -6 24 0 t24 0 t24 0 t24 0'} key={y} />
        ))}
      </g>
    </svg>
  );
}

function Unseal({ gift, incoming }: { gift: Gift; incoming: boolean }) {
  const { envelope } = gift;
  const protectedGift = envelope.envelopeUnlockKeyHex === protectedKey;
  const [pass, setPass] = useState('');
  const [plain, setPlain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const target = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (incoming) focusResult(target.current);
  }, [incoming]);
  async function open() {
    setBusy(true);
    setPlain('');
    setError('');
    try {
      setPlain(await openGiftEnvelope(envelope, pass));
    } catch {
      setError(
        protectedGift
          ? 'Unable to unseal. Check the passphrase or ask for a fresh link.'
          : 'This envelope could not be authenticated.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <div className="card stack" ref={target} tabIndex={-1}>
        <Title icon={MailOpen}>Recipient unseal lab</Title>
        <p>
          {envelope.amountDisplay} {envelope.tokenSymbol} · <code>{short(envelope.recipientPayAddress)}</code>
        </p>
        {protectedGift ? (
          <label>
            Unlock passphrase
            <input
              type="password"
              value={pass}
              autoComplete="off"
              disabled={busy}
              onChange={(e) => {
                setPass(e.target.value);
                setPlain('');
                setError('');
              }}
            />
          </label>
        ) : (
          <p>Anyone with this link can open the memo.</p>
        )}
        <button className="btn dark" onClick={open} disabled={busy || (protectedGift && !pass.trim())}>
          <MailOpen />
          Unseal Gift Envelope
        </button>
        <ErrorText>{error}</ErrorText>
        {plain && (
          <div className="notice" role="status">
            <b>Decrypted memo</b>
            <div className="memo">{plain}</div>
          </div>
        )}
      </div>
      <div className="card stack">
        <h3>Launch on anomapay.app</h3>
        <p>
          Sealing a memo moves no funds. Confirm the address and amount with the recipient separately before
          entering them in AnomaPay. Gift links do not authenticate these details.
        </p>
        <CodeBlock label="Recipient PayAddress" value={envelope.recipientPayAddress} />
        <div className="between">
          <strong>
            {envelope.amountDisplay} {envelope.tokenSymbol}
          </strong>
          <CopyButton label="Copy amount" value={envelope.amountDisplay} />
        </div>
        <a className="btn dark" href="https://anomapay.app" target="_blank" rel="noreferrer">
          Launch on anomapay.app <ArrowUpRight />
        </a>
      </div>
    </div>
  );
}

export default function GiftEnvelopeTab({ sender, maya, data, hash }: Props) {
  const [asset, setAsset] = useState<Asset>('USDC');
  const [amount, setAmount] = useState('50');
  const [custom, setCustom] = useState(false);
  const [pasted, setPasted] = useState('');
  const [memo, setMemo] = useState(
    'Happy birthday! Claim privately on BNB Chain — zero public wallet history.',
  );
  const [pass, setPass] = useState('');
  const [gift, setGift] = useState<Gift>();
  const [incoming, setIncoming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preview = useRef<HTMLDivElement>(null);
  const address = custom ? pasted.trim() : maya.payAddress;
  const report = useAddress(address);
  const valid = validAmount(amount, asset);
  const envelope = gift?.envelope;
  const to = envelope?.recipientPayAddress ?? address;

  useEffect(() => {
    if (!hash.startsWith('#gift=')) return;
    let current = true;
    setBusy(true);
    setGift(undefined);
    setError('');
    readGift(hash)
      .then((result) => {
        if (current) {
          setIncoming(true);
          setGift(result);
        }
      })
      .catch(() => {
        if (current) {
          setError('This gift link is incomplete or invalid. Ask the sender for a new link.');
          focusResult(preview.current);
        }
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [hash]);

  function edit() {
    if (location.hash.startsWith('#gift=')) {
      history.replaceState(null, '', location.pathname + location.search);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    setGift(undefined);
    setIncoming(false);
    setError('');
  }
  async function seal() {
    edit();
    setBusy(true);
    try {
      // Link mode includes the storage key. Isolate each gift from the active sender.
      const signer = pass.trim() ? sender : await createShieldedIdentity(sender.label);
      const result = await sealGiftEnvelope({
        sender: signer,
        recipientPayAddress: address,
        tokenSymbol: asset,
        amountDisplay: amount,
        memoPlaintext: memo,
        giftPassphrase: pass,
      });
      setGift({ ...result, fingerprint: await fingerprint(result.envelope) });
      requestAnimationFrame(() => focusResult(preview.current));
    } catch {
      setError('Could not seal this envelope. Check your recipient and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="columns">
      <div className="card">
        <Title icon={PenLine}>Compose &amp; wax-seal gift envelope</Title>
        <fieldset disabled={busy} className="stack" onChange={edit}>
          <div className="pair">
            <AssetPicker value={asset} onChange={setAsset} />
            <label>
              Gift amount
              <div className="amount">
                <input
                  inputMode="decimal"
                  value={amount}
                  maxLength={26}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <span>{valid && '≈ ' + usd(Number(amount) * quote(asset, data))}</span>
              </div>
            </label>
          </div>
          {!valid ? (
            <ErrorText>Enter a positive amount with up to {token(asset).decimals} decimal places.</ErrorText>
          ) : (
            (isEstimate(asset, data) || asset === 'XAUm') && (
              <small className="estimate">
                Estimated USD value · {isEstimate(asset, data) ? 'reference rate' : 'Tether Gold proxy'}
              </small>
            )
          )}
          <div>
            <div className="between">
              <label htmlFor="recipient">Recipient</label>
              {report?.valid && (
                <span className="valid">
                  <CheckCircle2 /> Valid PayAddress
                </span>
              )}
            </div>
            <div className="recipient">
              {custom ? <ShieldCheck /> : <span>M</span>}
              <select
                id="recipient"
                value={custom ? 'custom' : 'maya'}
                onChange={(e) => setCustom(e.target.value === 'custom')}
              >
                <option value="maya">Maya (Shielded PayAddress)</option>
                <option value="custom">Paste a PayAddress</option>
              </select>
              <ChevronDown />
            </div>
            {custom && (
              <textarea
                className="mono"
                aria-label="Recipient PayAddress"
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder="Paste a 184-character PayAddress"
              />
            )}
            <ErrorText>{custom && report?.error}</ErrorText>
          </div>
          <label>
            Encrypted memo
            <textarea rows={3} maxLength={1000} value={memo} onChange={(e) => setMemo(e.target.value)} />
          </label>
          <label>
            Gift unlock passphrase <span className="optional">· Optional</span>
            <input
              type="password"
              autoComplete="new-password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              placeholder="Add a private unlock code"
            />
          </label>
          <small>
            {pass.trim()
              ? 'Share the passphrase separately. Only the memo is encrypted.'
              : 'Anyone with the link can read the memo. Add a passphrase to protect it.'}{' '}
            The amount and PayAddress are visible in the link.
          </small>
          <button
            className="btn primary"
            disabled={!valid || !report?.valid || busy || !memo.trim()}
            onClick={seal}
          >
            <LockKeyhole />
            {busy ? 'Preparing envelope…' : 'Seal Gift Envelope'}
          </button>
          <small className="center">
            Seals your memo locally.{' '}
            {custom
              ? 'Complete the payment in AnomaPay.'
              : 'Maya is a temporary demo address. Never send real funds to it.'}
          </small>
        </fieldset>
      </div>
      <div className="stack" ref={preview} tabIndex={-1}>
        <div className="card preview stack">
          <div className="between">
            <Title icon={Eye}>Envelope preview</Title>
            <span className={'badge ' + (gift ? 'verified' : '')}>
              <i />
              {gift ? 'Sealed' : 'Draft'}
            </span>
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="paper">
            <Postage />
            <div className="overline">A private gift for</div>
            <h3>{to === maya.payAddress ? 'Maya' : 'You'}</h3>
            <div className="faceValue">
              {envelope?.amountDisplay ?? (valid ? amount : '—')} <em>{envelope?.tokenSymbol ?? asset}</em>
            </div>
            <code>{to && short(to)}</code>
            {gift ? <WaxSealMark key={gift.fingerprint} stamp /> : <Gift className="draftGift" />}
          </div>
          <div className="center row">
            <LockKeyhole />
            AES-256-GCM · {gift ? 'Memo encrypted' : 'Encrypted when sealed'}
          </div>
          {gift && (
            <>
              <CodeBlock label="Ciphertext fingerprint · SHA-256" value={gift.fingerprint} />
              <CopyButton label="Copy gift link" value={location.href.split('#')[0] + gift.shareHash} />
            </>
          )}
        </div>
        {gift ? (
          <Unseal key={gift.fingerprint} gift={gift} incoming={incoming} />
        ) : (
          <div className="card stack">
            <Title icon={MailOpen}>Recipient unseal lab</Title>
            <p>Seal your envelope to copy its link and try opening it as the recipient.</p>
          </div>
        )}
      </div>
    </div>
  );
}
