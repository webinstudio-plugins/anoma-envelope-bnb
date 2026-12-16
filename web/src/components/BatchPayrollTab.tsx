import { useEffect, useRef, useState } from 'react';
import { Download, FileKey2, Layers3, Plus, Trash2, Users } from 'lucide-react';
import { formatUnits } from 'viem';
import { getConsumedResources, getCreatedResources, type Parameters } from '@anomaorg/anoma-app-sdk';
import {
  compileRealArmShieldedBatch,
  type CompiledArmBatchResult as Result,
  type PayoutRecipientInput,
  type WalletIdentity,
} from '../lib/anomaArmEngine';
import {
  AssetPicker,
  CodeBlock,
  ErrorText,
  focusResult,
  Title,
  token,
  validAmount,
  WaxSealMark,
  type Asset,
} from './shared';

type Props = { sender: WalletIdentity; maya: WalletIdentity; leo: WalletIdentity };
type Row = Omit<PayoutRecipientInput, 'amountHuman'> & { amount: string };
const presets = [
  { name: 'Creator Team Split', asset: 'USDC', notes: '600, 400', amounts: ['450', '275', '125'] },
  { name: 'Multi-Note Retainer', asset: 'USDT', notes: '900, 500, 300', amounts: ['800', '425', '250'] },
  { name: 'XAUm Gold Bonus', asset: 'XAUm', notes: '1, 0.5', amounts: ['0.6', '0.4', '0.25'] },
] as const;
type Preset = (typeof presets)[number];
const evm = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';
const number = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 8 });

function download(json: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'anoma-arm-parameters.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Results({ result }: { result: Result }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    focusResult(ref.current);
  }, []);
  // Use raw units, in the same consumed/created order as the engine's note summaries.
  const parameters: Parameters = JSON.parse(result.parametersJson);
  const units = [...getConsumedResources(parameters), ...getCreatedResources(parameters)].map(
    ({ resource }) => BigInt(resource.quantity),
  );
  const format = (n: bigint) =>
    formatUnits(n, token(result.tokenSymbol as Asset).decimals) + ' ' + result.tokenSymbol;
  const change = units.reduce(
    (total, n, i) => (result.notesSummary[i].kind === 'CREATED_CHANGE' ? total + n : total),
    0n,
  );
  const metrics = [
    ['Consumed UTXOs', result.consumedCount],
    ['Created Notes', result.createdCount],
    ['Shielded Outputs', result.shieldedOutputsCount],
    ['BSC EVM Unwraps', result.evmUnwrapOutputsCount],
    ['Auto Change Returned', format(change)],
    ['WASM Latency (ms)', result.compileLatencyMs],
  ];
  return (
    <div className="stack results" tabIndex={-1} ref={ref}>
      <div className="card stack">
        <div className="row">
          <WaxSealMark stamp />
          <div>
            <h2>Batch authorized</h2>
            <p>Signed in your browser · No payment submitted</p>
          </div>
        </div>
        <div className="metrics">
          {metrics.map(([label, value]) => (
            <div key={label}>
              <small>{label}</small>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        <h3>ARM note transitions</h3>
        <table className="notes">
          <thead>
            <tr>
              {['Transition', 'Quantity', 'logicRef', 'labelRef', 'nonce', 'Ephemeral'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.notesSummary.map((n, i) => (
              <tr key={i}>
                <td data-label="Transition">
                  <code>{n.kind}</code>
                </td>
                <td data-label="Quantity">{format(units[i])}</td>
                {(['logicRef', 'labelRef', 'nonce'] as const).map((field) => (
                  <td data-label={field} key={field}>
                    <code>{n[field]}</code>
                  </td>
                ))}
                <td data-label="Ephemeral">
                  <span className={'badge ' + (n.isEphemeral ? '' : 'verified')}>
                    {n.isEphemeral ? 'Yes' : 'No'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card stack">
        <Title icon={FileKey2}>Cryptographic proof bundle</Title>
        {result.nullifiersHex.map((n, i) => (
          <CodeBlock key={i} label={'nullifiersHex[' + i + ']'} value={n} />
        ))}
        <CodeBlock label="authoritySignatureHex" value={result.authoritySignatureHex} />
        <CodeBlock label="logicVerifyingKey" value={result.logicVerifyingKey} />
        <p className="warning">
          Keep this JSON private. It contains the sender’s nullifier key, witness data and payout details. The
          local notes and placeholder contracts are for demonstration only.
        </p>
        <button className="btn dark" onClick={() => download(result.parametersJson)}>
          <Download />
          Download ARM Parameters JSON
        </button>
        <details>
          <summary>Inspect raw Parameters JSON</summary>
          <pre>{result.parametersJson}</pre>
        </details>
      </div>
    </div>
  );
}

export default function BatchPayrollTab({ sender, maya, leo }: Props) {
  function team(preset: Preset): Row[] {
    const [a, b, c] = preset.amounts;
    return [
      {
        id: 'maya',
        label: maya.label,
        mode: 'AnomaAddress',
        address: maya.payAddress,
        amount: a,
        cadence: 'Monthly Payroll',
      },
      {
        id: 'leo',
        label: leo.label,
        mode: 'AnomaAddress',
        address: leo.payAddress,
        amount: b,
        cadence: 'Weekly Retainer',
      },
      {
        id: 'vendor',
        label: 'Studio vendor',
        mode: 'EvmAddress',
        address: evm,
        amount: c,
        cadence: 'One-Time Gift',
      },
    ];
  }
  const [asset, setAsset] = useState<Asset>('USDC');
  const [notes, setNotes] = useState<string>(presets[0].notes);
  const [rows, setRows] = useState(() => team(presets[0]));
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const amounts = notes.split(',').map((v) => v.trim());
  const valid = (v: string) => validAmount(v, asset);
  const sum = (values: string[]) => values.reduce((total, n) => total + Number(n), 0);
  const totals = rows.map((r) => r.amount);
  function reset() {
    setResult(undefined);
    setError('');
  }
  function patch(id: string, values: Partial<Row>) {
    setRows(rows.map((r) => (r.id === id ? { ...r, ...values } : r)));
  }
  async function compile() {
    reset();
    if (!amounts.every(valid) || !totals.every(valid)) {
      setError(
        'Use positive note and payout amounts with up to ' + token(asset).decimals + ' decimal places.',
      );
      return;
    }
    setBusy(true);
    try {
      setResult(
        await compileRealArmShieldedBatch({
          sender,
          tokenSymbol: asset,
          vaultNotesHuman: amounts.map(Number),
          recipients: rows.map(({ amount, ...row }) => ({ ...row, amountHuman: Number(amount) })),
        }),
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Cannot compile these payouts. Check the addresses and note values.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <fieldset disabled={busy} className="card stack" onChange={reset}>
        <Title icon={Layers3}>Shielded payroll &amp; ARM batch compiler</Title>
        <div className="row wrapRow">
          {presets.map((p) => (
            <button
              className="btn compact"
              key={p.name}
              onClick={() => {
                reset();
                setAsset(p.asset);
                setNotes(p.notes);
                setRows(team(p));
              }}
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className="vaultInputs">
          <AssetPicker value={asset} onChange={setAsset} />
          <label>
            Shielded vault notes · comma-separated
            <input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div>
            <small>Vault total</small>
            <h3>
              {amounts.every(valid) ? number(sum(amounts)) : '—'} {asset}
            </h3>
          </div>
        </div>
        <div className="between">
          <h3 className="row">
            <Users />
            Recipients
          </h3>
          <button
            className="btn compact"
            onClick={() => {
              reset();
              setRows([
                ...rows,
                {
                  id: crypto.randomUUID(),
                  label: '',
                  address: '',
                  amount: '',
                  mode: 'AnomaAddress',
                  cadence: 'Monthly Payroll',
                },
              ]);
            }}
          >
            <Plus />
            Add recipient
          </button>
        </div>
        {rows.map((r, i) => (
          <div className="payout" key={r.id}>
            <label>
              Name
              <input
                value={r.label}
                placeholder="Contributor"
                onChange={(e) => patch(r.id, { label: e.target.value })}
              />
            </label>
            <label>
              Output
              <select
                value={r.mode}
                onChange={(e) => patch(r.id, { mode: e.target.value as Row['mode'], address: '' })}
              >
                <option>AnomaAddress</option>
                <option>EvmAddress</option>
              </select>
            </label>
            <label className="destination">
              {r.mode === 'AnomaAddress' ? 'Shielded PayAddress' : 'Public BSC address'}
              <textarea
                className="mono"
                rows={2}
                value={r.address}
                onChange={(e) => patch(r.id, { address: e.target.value })}
              />
            </label>
            <label>
              Amount
              <input
                inputMode="decimal"
                value={r.amount}
                onChange={(e) => patch(r.id, { amount: e.target.value })}
              />
            </label>
            <label>
              Cadence
              <select
                value={r.cadence}
                onChange={(e) => patch(r.id, { cadence: e.target.value as Row['cadence'] })}
              >
                <option>One-Time Gift</option>
                <option>Monthly Payroll</option>
                <option>Weekly Retainer</option>
              </select>
            </label>
            <button
              className="iconBtn"
              aria-label={'Remove recipient ' + (i + 1)}
              onClick={() => {
                reset();
                setRows(rows.filter((row) => row.id !== r.id));
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        <p>
          Cadence labels help plan each pay run. Compile each period separately. The studio creates local
          example notes and never schedules or submits payments.
        </p>
        <ErrorText>{error}</ErrorText>
        <div className="between wrapRow">
          <strong>
            Total payout · {totals.every(valid) ? number(sum(totals)) : '—'} {asset}
          </strong>
          <button className="btn primary" onClick={compile} disabled={!rows.length || busy}>
            <Layers3 />
            {busy ? 'Compiling…' : 'Compile Real ARM Shielded Batch'}
          </button>
        </div>
      </fieldset>
      {result && <Results result={result} />}
    </div>
  );
}
