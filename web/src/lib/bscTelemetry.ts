import { ANOMA_BSC_TOKENS } from './anomaArmEngine';

export interface BscMainnetTelemetry {
  chainId: number;
  blockNumber: number;
  gasPriceGwei: string;
  rpcEndpoint: string;
  pricesUsd: Record<string, number>;
  quotedSymbols?: string[];
  fetchedAt: string;
  live: boolean;
}

const BSC_RPC_CANDIDATES = [
  'https://bsc-dataseed.bnbchain.org',
  'https://bsc-rpc.publicnode.com',
];

async function rpcCall(method: string): Promise<{ result: string; endpoint: string }> {
  for (const endpoint of BSC_RPC_CANDIDATES) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: [] }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (json?.result) return { result: String(json.result), endpoint };
    } catch {
      // try next public BSC RPC
    }
  }
  throw new Error('All public BSC Mainnet RPC endpoints timed out');
}

export async function fetchLiveBscTelemetry(): Promise<BscMainnetTelemetry> {
  const pricesUsd: Record<string, number> = {};
  const quotedSymbols: string[] = [];
  for (const t of ANOMA_BSC_TOKENS) {
    pricesUsd[t.symbol] = t.fallbackUsd;
  }

  let blockNumber = 0;
  let gasPriceGwei = '0.10';
  let rpcEndpoint = BSC_RPC_CANDIDATES[0];
  let live = false;

  try {
    const [blk, gas] = await Promise.all([rpcCall('eth_blockNumber'), rpcCall('eth_gasPrice')]);
    blockNumber = parseInt(blk.result, 16);
    gasPriceGwei = (Number(BigInt(gas.result)) / 1e9).toFixed(2);
    rpcEndpoint = blk.endpoint;
    live = blockNumber > 0;
  } catch {
    live = false;
  }

  try {
    const ids = Array.from(new Set(ANOMA_BSC_TOKENS.map((t) => `coingecko:${t.coingeckoId}`))).join(',');
    const res = await fetch(`https://coins.llama.fi/prices/current/${ids}`, {
      signal: AbortSignal.timeout(7000),
    });
    if (res.ok) {
      const json = await res.json();
      const coins = json?.coins ?? {};
      for (const t of ANOMA_BSC_TOKENS) {
        const entry = coins[`coingecko:${t.coingeckoId}`];
        if (entry && typeof entry.price === 'number' && Number.isFinite(entry.price) && entry.price > 0) {
          pricesUsd[t.symbol] = entry.price;
          quotedSymbols.push(t.symbol);
        }
      }
    }
  } catch {
    // keep fallback USD reference rates cleanly
  }

  return {
    chainId: 56,
    blockNumber,
    gasPriceGwei,
    rpcEndpoint,
    pricesUsd,
    quotedSymbols,
    fetchedAt: new Date().toISOString(),
    live,
  };
}
