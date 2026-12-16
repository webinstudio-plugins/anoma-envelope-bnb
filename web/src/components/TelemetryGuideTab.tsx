import { Activity, ArrowUpRight, BookOpen, RefreshCw, ShieldCheck } from 'lucide-react';
import { ANOMA_BSC_TOKENS } from '../lib/anomaArmEngine';
import type { BscMainnetTelemetry } from '../lib/bscTelemetry';
import { isEstimate, quote, Title, usd } from './shared';

export default function TelemetryGuideTab({
  data,
  refresh,
  refreshing,
}: {
  data?: BscMainnetTelemetry;
  refresh: () => void;
  refreshing: boolean;
}) {
  return (
    <div className="stack">
      <div className="card stack">
        <div className="between wrapRow">
          <Title icon={Activity}>BNB Smart Chain · Chain 56</Title>
          <button className="btn dark" disabled={refreshing} onClick={refresh}>
            <RefreshCw />
            {refreshing ? 'Refreshing…' : 'Refresh Live RPC'}
          </button>
        </div>
        <div className="metrics">
          <div>
            <small>Mainnet block</small>
            <strong>{data?.live ? '#' + data.blockNumber.toLocaleString('en-US') : '—'}</strong>
          </div>
          <div>
            <small>Gas price</small>
            <strong>{data?.live ? data.gasPriceGwei + ' Gwei' : '—'}</strong>
          </div>
          <div>
            <small>Last check</small>
            <strong>{data ? new Date(data.fetchedAt).toLocaleString() : '—'}</strong>
          </div>
        </div>
        <p>
          RPC endpoint ·{' '}
          <code>
            {data?.live ? data.rpcEndpoint : refreshing ? 'Connecting…' : 'Unavailable. Refresh to retry.'}
          </code>
        </p>
        <h3>AnomaPay assets</h3>
        <table className="prices">
          <thead>
            <tr>
              <th>Asset</th>
              <th>USD reference</th>
              <th>BNB Chain contract · BscScan</th>
            </tr>
          </thead>
          <tbody>
            {ANOMA_BSC_TOKENS.map(({ symbol, address, name }) => (
              <tr key={symbol}>
                <td>
                  <strong title={name}>{symbol}</strong>
                </td>
                <td>
                  {usd(quote(symbol, data))}
                  <small>{isEstimate(symbol, data) ? 'Reference' : 'DefiLlama'}</small>
                </td>
                <td>
                  <a href={'https://bscscan.com/token/' + address} target="_blank" rel="noreferrer">
                    <code>{address}</code> <ArrowUpRight />
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Quotes refresh every minute. “Reference” indicates a built-in estimate when no quote was available.
          The XAUm quote uses a Tether Gold price proxy.
        </p>
      </div>
      <div className="columns">
        <div className="card stack guide">
          <Title icon={ShieldCheck}>Mainnet V1 boundary</Title>
          <h3>In your browser</h3>
          <p>
            <code>@anomaorg/anoma-app-sdk@2.0.1</code> and <code>@anomaorg/arm-bindings@2.0.0</code> run the
            Rust-WASM ARM locally. UserKeyring creation, PayAddress decoding, AES-256-GCM memo and vault
            encryption, note selection and batch signing all work here.
          </p>
          <p>
            Public Chain 56 RPC calls and DefiLlama price requests supply the network data. No server holds
            your keys. The demo seed is public and the demo recipients are temporary. Never send them real
            assets.
          </p>
          <h3>In AnomaPay</h3>
          <p>
            Actual settlement requires a funded ERC-20 Permit2 wrap, live contract and fee configuration, and
            the Mainnet V1 hosted sequencer and prover. This studio uses local notes and placeholder
            addresses. It never relays transactions or issues transaction hashes.
          </p>
          <a className="btn dark" href="https://anomapay.app" target="_blank" rel="noreferrer">
            Open AnomaPay App <ArrowUpRight />
          </a>
        </div>
        <div className="card stack guide">
          <Title icon={BookOpen}>SDK v2.0.1 developer notes</Title>
          <h3>Initialize once</h3>
          <p>
            Await the SDK’s named <code>initSdk()</code> export before accessing keyrings or resources.
            Exclude the bindings from Vite dependency optimization so the WASM URL resolves correctly.
          </p>
          <pre>{"optimizeDeps: { exclude: ['@anomaorg/arm-bindings'] }"}</pre>
          <h3>Resolve and authorize</h3>
          <p>
            <code>TransferLogic</code> creates input resources. <code>ParametersDraftResolver</code> selects
            notes and calculates change. <code>PayloadBuilder.withAuthorization()</code> signs the action tree
            with the local authority key.
          </p>
          <h3>Identify change</h3>
          <p>
            <code>getOwnedCreatedResources()</code> finds outputs belonging to the sender’s encryption key.
            The compiler classifies these as change, including payments back to the sender. Unselected notes
            remain unspent.
          </p>
        </div>
      </div>
    </div>
  );
}
