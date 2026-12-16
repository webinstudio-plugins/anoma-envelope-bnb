import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Gift,
  Layers3,
  LockKeyhole,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { gsap } from 'gsap';
import { createShieldedIdentity, ensureAnomaArmWasm, type WalletIdentity } from './lib/anomaArmEngine';
import { fetchLiveBscTelemetry, type BscMainnetTelemetry } from './lib/bscTelemetry';
import { ErrorText, reduced, WaxSealMark } from './components/shared';
import IdentityStrip from './components/IdentityStrip';
import GiftEnvelopeTab from './components/GiftEnvelopeTab';
import BatchPayrollTab from './components/BatchPayrollTab';
import PrivacyExplainerTab from './components/PrivacyExplainerTab';
import TelemetryGuideTab from './components/TelemetryGuideTab';

const tabs = [
  ['gift', Gift, 'Gift Envelopes', 'Shielded Gift Envelopes'],
  ['batch', Layers3, 'Shielded Payroll', 'Shielded Payroll & ARM Batch Compiler'],
  ['explainer', BookOpen, 'Privacy Explainer', 'Interactive Privacy Explainer & PayAddress Anatomy'],
  ['telemetry', Activity, 'Live Telemetry', 'Live BNB Telemetry & SDK v2.0.1 Production Guide'],
] as const;

function Bnb() {
  return (
    <svg className="bnb" viewBox="0 0 24 24" fill="#e7a913" aria-hidden="true">
      <path d="M12 0 19 7 16.4 9.6 12 5.2 7.6 9.6 5 7ZM2.6 9.4 5.2 12 2.6 14.6 0 12ZM12 8.8 15.2 12 12 15.2 8.8 12ZM21.4 9.4 24 12 21.4 14.6 18.8 12ZM12 24 5 17 7.6 14.4 12 18.8 16.4 14.4 19 17Z" />
    </svg>
  );
}

export default function App() {
  const [people, setPeople] = useState<WalletIdentity[]>([]);
  const [sender, maya, leo] = people;
  const [error, setError] = useState('');
  const [data, setData] = useState<BscMainnetTelemetry>();
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState(0);
  const [hash, setHash] = useState(location.hash);
  const hero = useRef<HTMLDivElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setData(await fetchLiveBscTelemetry());
    } catch {
      setData(undefined);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    ensureAnomaArmWasm()
      .then(() =>
        Promise.all([
          createShieldedIdentity('Sender Studio', 'anoma-envelope-demo-sender'),
          createShieldedIdentity('Maya · Creator'),
          createShieldedIdentity('Leo · Designer'),
        ]),
      )
      .then(setPeople)
      .catch(() => setError('ARM could not start. Use HTTPS or localhost and reload to retry.'));
    void refresh();
    const interval = setInterval(refresh, 60000);
    function visitLink() {
      setHash(location.hash);
      if (location.hash.startsWith('#gift=')) setTab(0);
    }
    window.addEventListener('hashchange', visitLink);
    return () => {
      clearInterval(interval);
      window.removeEventListener('hashchange', visitLink);
    };
  }, [refresh]);

  useLayoutEffect(() => {
    if (reduced()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.intro > *',
        { y: 10, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.48,
          stagger: 0.065,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        },
      );
    }, hero);
    return () => ctx.revert();
  }, []);
  useLayoutEffect(() => {
    if (reduced()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        workspace.current,
        { y: 8, opacity: 0.4 },
        { y: 0, opacity: 1, duration: 0.32, ease: 'power2.out', clearProps: 'transform,opacity' },
      );
    });
    return () => ctx.revert();
  }, [tab]);

  const network = data?.live
    ? '#' + data.blockNumber.toLocaleString('en-US') + ' · ' + data.gasPriceGwei + ' Gwei'
    : refreshing
      ? 'Connecting…'
      : 'RPC offline';
  return (
    <>
      <header>
        <div className="wrap bar">
          <div className="logo">
            <WaxSealMark />
            AnomaEnvelope
          </div>
          <div className="pills">
            <span className="pill">
              <Bnb />
              BNB Chain 56 <span className="light">{network}</span>
            </span>
            <span className={'pill ' + (sender ? 'verified' : '')}>
              <i /> Rust-WASM ARM v2.0.1 {sender ? 'Ready' : error ? 'offline' : 'loading'}
            </span>
          </div>
          <a className="btn dark" href="https://anomapay.app" target="_blank" rel="noreferrer">
            <span>
              Open AnomaPay<span className="wide"> App</span>
            </span>
            <ArrowUpRight />
          </a>
        </div>
      </header>
      <main>
        <div className="hero" ref={hero}>
          <div className="art">
            <img src="/stationery.webp" fetchPriority="high" alt="" />
          </div>
          <div className="wrap intro">
            <div className="overline">
              <span>BNB Privacy Hackathon</span> · AnomaPay Track · Real client-side Rust-WASM ARM
            </div>
            <h1>
              Private gifts &amp; shielded
              <br /> payouts on BNB Chain,
              <br /> <em>sealed like a letter.</em>
            </h1>
            <p>
              Give a birthday gift, pay a freelance retainer, or reward a contributor without exposing their
              entire wallet balance and history.
            </p>
            <div className="features">
              <span>
                <LockKeyhole />
                Encrypted gifts
              </span>
              <span>
                <Layers3 />
                Private payroll
              </span>
              <span>
                <ShieldCheck />
                Zero custody
              </span>
            </div>
            <div className="network">
              <span>
                <Bnb />
                BNB Mainnet {network}
              </span>
              <span>5 BSC assets</span>
              <span>0 server custody</span>
            </div>
          </div>
        </div>
        <div className="wrap studio">
          <ErrorText>{error}</ErrorText>
          {sender ? (
            <IdentityStrip sender={sender} replace={(s) => setPeople([s, maya, leo])} />
          ) : (
            !error && <div className="card">Preparing your shielded identity…</div>
          )}
          <nav role="tablist" aria-label="Studio">
            {tabs.map(([id, Icon, label, title], i) => (
              <button
                key={id}
                role="tab"
                id={'tab-' + id}
                aria-controls={'panel-' + id}
                aria-selected={tab === i}
                tabIndex={tab === i ? 0 : -1}
                title={title}
                aria-label={'0' + (i + 1) + ' · ' + title}
                onClick={() => setTab(i)}
                onKeyDown={(e) => {
                  const index = (
                    { ArrowRight: (i + 1) % 4, ArrowLeft: (i + 3) % 4, Home: 0, End: 3 } as Record<
                      string,
                      number
                    >
                  )[e.key];
                  if (index !== undefined) {
                    e.preventDefault();
                    setTab(index);
                    document.getElementById('tab-' + tabs[index][0])?.focus();
                  }
                }}
              >
                <Icon />
                <span>
                  <small>0{i + 1} · </small>
                  {label}
                </span>
              </button>
            ))}
          </nav>
          <div ref={workspace}>
            {tabs.map(([id], i) => (
              <section
                key={id}
                id={'panel-' + id}
                role="tabpanel"
                aria-labelledby={'tab-' + id}
                hidden={i !== tab}
              >
                {id === 'gift' && sender && <GiftEnvelopeTab {...{ sender, maya, data, hash }} />}
                {id === 'batch' && sender && (
                  <BatchPayrollTab key={sender.payAddress} {...{ sender, maya, leo }} />
                )}
                {id === 'explainer' && sender && <PrivacyExplainerTab {...{ sender, maya }} />}
                {id === 'telemetry' && <TelemetryGuideTab {...{ data, refresh, refreshing }} />}
              </section>
            ))}
          </div>
          <footer>
            <span>
              <Wallet />
              Local session only · Back up random keyrings before closing this page.
            </span>
          </footer>
        </div>
      </main>
    </>
  );
}
