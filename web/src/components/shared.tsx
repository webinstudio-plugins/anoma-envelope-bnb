import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Copy, LockKeyhole, Mail, type LucideIcon } from 'lucide-react';
import { gsap } from 'gsap';
import { ANOMA_BSC_TOKENS, inspectPayAddress, type DecodedPayAddressReport } from '../lib/anomaArmEngine';
import type { BscMainnetTelemetry } from '../lib/bscTelemetry';

export type Asset = (typeof ANOMA_BSC_TOKENS)[number]['symbol'];
export const token = (symbol: Asset) => ANOMA_BSC_TOKENS.find((t) => t.symbol === symbol)!;
export const short = (value: string) => value.slice(0, 10) + '…' + value.slice(-7);
export const usd = (value: number) =>
  value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: value > 0 && value < 1 ? 8 : 2,
  });
export const quote = (symbol: Asset, data?: BscMainnetTelemetry) =>
  data?.pricesUsd[symbol] ?? token(symbol).fallbackUsd;
export const isEstimate = (symbol: Asset, data?: BscMainnetTelemetry) =>
  !data?.quotedSymbols?.includes(symbol);
export const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const focusResult = (node: HTMLElement | null) => {
  node?.focus({ preventScroll: true });
  node?.scrollIntoView({ behavior: reduced() ? 'instant' : 'smooth', block: 'start' });
};
export function validAmount(value: string, symbol: Asset) {
  const decimals = token(symbol).decimals;
  return (
    /^(?:\d+\.?\d*|\.\d+)$/.test(value) &&
    (value.split('.')[1]?.length ?? 0) <= decimals &&
    Number(value) > 0 &&
    Number.isSafeInteger(Math.round(Number(value) * 10 ** decimals))
  );
}
export function useAddress(address: string) {
  const [result, setResult] = useState<{ address: string; report: DecodedPayAddressReport }>();
  useEffect(() => {
    let current = true;
    inspectPayAddress(address)
      .then((report) => {
        if (current) setResult({ address, report });
      })
      .catch(() => {
        if (current)
          setResult({
            address,
            report: { valid: false, error: 'Unable to decode this PayAddress.', length: address.length },
          });
      });
    return () => {
      current = false;
    };
  }, [address]);
  return result?.address === address ? result.report : undefined;
}
export function WaxSealMark({ stamp = false }: { stamp?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (!stamp || reduced()) return;
    const ctx = gsap.context(() => {
      gsap
        .timeline()
        .fromTo(
          ref.current,
          { scale: 1.85, rotate: -22, opacity: 0 },
          { scale: 0.86, rotate: 4, opacity: 1, duration: 0.31, ease: 'power3.in' },
        )
        .to(ref.current, {
          scale: 1,
          rotate: 0,
          duration: 0.42,
          ease: 'back.out(3)',
          clearProps: 'transform,opacity',
        });
    });
    return () => ctx.revert();
  }, [stamp]);
  const Icon = stamp ? LockKeyhole : Mail;
  return (
    <span ref={ref} className={'seal' + (stamp ? ' stamped' : '')} aria-hidden="true">
      <svg viewBox="0 0 48 48">
        <path
          fill="#a32f20"
          d="M24 2Q30 1 35 5Q44 7 45 15Q50 24 45 32Q44 40 36 43Q29 49 21 46Q12 47 8 40Q1 36 2 27Q-1 19 5 13Q7 5 16 5Q20 1 24 2"
        />
        <path
          fill="#dc503b"
          d="M24 1Q30 0 35 4Q44 6 45 14Q50 23 45 31Q44 39 36 42Q29 48 21 45Q12 46 8 39Q1 35 2 26Q-1 18 5 12Q7 4 16 4Q20 0 24 1"
        />
        <circle cx="24" cy="23" r="17" stroke="#ffb29a" strokeWidth="1.3" fill="#d44633" />
        <path d="M7 23A17 17 0 0 1 41 23" fill="none" stroke="#9e311f" strokeWidth="1.5" />
      </svg>
      <Icon size={22} />
    </span>
  );
}
export function CopyButton({
  value,
  label = 'Copy',
  iconOnly = false,
}: {
  value: string;
  label?: string;
  iconOnly?: boolean;
}) {
  const [state, setState] = useState('');
  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(() => setState(''), 1800);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <button
      type="button"
      className={iconOnly ? 'iconBtn' : 'btn compact'}
      aria-label={state || label}
      title={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setState('Copied');
        } catch {
          setState('Copy failed');
        }
      }}
    >
      {state === 'Copied' ? <Check color="var(--sage)" /> : <Copy />}
      {(!iconOnly || state === 'Copy failed') && (state || label)}
    </button>
  );
}
export function CodeBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="codeBox">
      <div className="between">
        <b>{label}</b>
        <CopyButton value={value} label={'Copy ' + label} iconOnly />
      </div>
      <pre>{value}</pre>
    </div>
  );
}
export function Title({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <h2>
      <span className="tile">
        <Icon />
      </span>
      {children}
    </h2>
  );
}
export function AssetPicker({ value, onChange }: { value: Asset; onChange: (symbol: Asset) => void }) {
  return (
    <label>
      Asset
      <div className="asset">
        <span className={'coin ' + value} aria-hidden="true">
          {{ USDC: '$', USDT: '₮', ETH: '♦', WBTC: '₿', XAUm: 'Au' }[value]}
        </span>
        <select value={value} onChange={(e) => onChange(e.target.value as Asset)}>
          {ANOMA_BSC_TOKENS.map((t) => (
            <option key={t.symbol}>{t.symbol}</option>
          ))}
        </select>
        <ChevronDown />
      </div>
    </label>
  );
}
export function ErrorText({ children }: { children?: ReactNode }) {
  return children ? (
    <p className="error" role="alert">
      {children}
    </p>
  ) : null;
}
