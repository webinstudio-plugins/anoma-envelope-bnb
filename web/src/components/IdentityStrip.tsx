import { useState } from 'react';
import { ChevronDown, Fingerprint, KeyRound, RefreshCw, Vault } from 'lucide-react';
import {
  createShieldedIdentity,
  exportEncryptedKeyringVault,
  verifyEncryptedKeyringVault,
  type WalletIdentity,
} from '../lib/anomaArmEngine';
import { CopyButton, ErrorText, short } from './shared';

export default function IdentityStrip({
  sender,
  replace,
}: {
  sender: WalletIdentity;
  replace: (s: WalletIdentity) => void;
}) {
  const [drawer, setDrawer] = useState('');
  const [pass, setPass] = useState('');
  const [hex, setHex] = useState('');
  const [verified, setVerified] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const demo = sender.label === 'Sender Studio';
  function clear() {
    setError('');
    setVerified('');
  }
  function toggle(next: string) {
    setDrawer(drawer === next ? '' : next);
    setPass('');
    clear();
  }
  async function run(action: 'derive' | 'random' | 'export' | 'verify') {
    clear();
    setBusy(true);
    try {
      if (action === 'export') {
        setHex(await exportEncryptedKeyringVault(sender.keyring, pass));
      } else if (action === 'verify') {
        const result = await verifyEncryptedKeyringVault(hex.trim(), pass);
        if (result.restored) setVerified(result.payAddress);
      } else {
        const identity =
          action === 'derive'
            ? await createShieldedIdentity('Derived sender', pass)
            : await createShieldedIdentity('Random sender');
        replace(identity);
        setHex('');
        toggle('');
      }
    } catch {
      setError(
        action === 'verify'
          ? 'Could not verify this backup. Check the passphrase and vault hex.'
          : 'Keyring operation failed. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card identity">
      <div className="idBar">
        <div className="idInfo">
          <div className="avatar">
            <Fingerprint />
          </div>
          <div>
            <div className="row">
              <strong>{sender.label}</strong>
              <span className="badge verified">
                <i />
                {demo ? 'Demo keyring' : '5-domain ARM'}
              </span>
            </div>
            <div className="row">
              <code title={sender.payAddress}>{short(sender.payAddress)}</code>
              <CopyButton iconOnly value={sender.payAddress} label="Copy 184-char PayAddress" />
            </div>
          </div>
        </div>
        <div className="actions">
          <button
            disabled={busy}
            onClick={() => (demo ? run('random') : toggle('random'))}
            aria-label="Generate Fresh Random Keyring"
          >
            <RefreshCw />
            <span>Fresh keyring</span>
          </button>
          <button disabled={busy} onClick={() => toggle('derive')} aria-expanded={drawer === 'derive'}>
            <KeyRound />
            <span>
              Derive<span className="wide"> from passphrase</span>
            </span>
          </button>
          <button
            disabled={busy}
            onClick={() => toggle('vault')}
            aria-expanded={drawer === 'vault'}
            aria-label="Export / Verify AES-256-GCM Vault Backup"
          >
            <Vault />
            Vault backup
            <ChevronDown />
          </button>
        </div>
      </div>
      {drawer && (
        <div className="drawer stack">
          {drawer === 'vault' ? (
            <>
              <h3>Export / Verify AES-256-GCM vault backup</h3>
              <p>
                Keep your backup and a unique, strong passphrase separately.{' '}
                {demo && 'The demo sender uses a public seed. Never fund it.'}
              </p>
              <label>
                Vault passphrase
                <input
                  type="password"
                  autoComplete="new-password"
                  value={pass}
                  onChange={(e) => {
                    setPass(e.target.value);
                    clear();
                  }}
                />
              </label>
              <label>
                Encrypted vault hex
                <textarea
                  className="mono"
                  value={hex}
                  onChange={(e) => {
                    setHex(e.target.value);
                    clear();
                  }}
                  placeholder="Export a new backup or paste an existing one"
                />
              </label>
              <div className="row wrapRow">
                <button className="btn dark" disabled={busy || !pass.trim()} onClick={() => run('export')}>
                  Export vault
                </button>
                <button
                  className="btn"
                  disabled={busy || !pass.trim() || !hex.trim()}
                  onClick={() => run('verify')}
                >
                  Verify backup
                </button>
                {hex && <CopyButton value={hex} label="Copy vault hex" />}
              </div>
              {verified && (
                <div className="notice" role="status">
                  Backup verified ·{' '}
                  {verified === sender.payAddress ? 'Matches this sender' : 'Different PayAddress'}
                  <code>{verified}</code>
                </div>
              )}
            </>
          ) : (
            <>
              <p>
                Replacing the current sender clears its batch draft. Back up any random keyring before
                switching.
              </p>
              {drawer === 'derive' && (
                <label>
                  Derive from passphrase
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={pass}
                    onChange={(e) => setPass(e.target.value)}
                    placeholder="Use a unique, high-entropy passphrase"
                  />
                </label>
              )}
              <div>
                <button
                  className="btn dark"
                  disabled={busy || (drawer === 'derive' && !pass.trim())}
                  onClick={() => run(drawer === 'derive' ? 'derive' : 'random')}
                >
                  {drawer === 'derive' ? 'Derive keyring' : 'Generate Fresh Random Keyring'}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
