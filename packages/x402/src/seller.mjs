// x402 seller (resource server) on Concordium testnet.
//
// Serves a tiny paid resource — a demo "verified market-data feed" — for
// 0.001 CCD (1000 microCCD, exact scheme, CCD native) via HTTP 402.
//
//   GET /data            → 402 Payment Required (no X-Payment header)
//   GET /data + X-Payment → verify + settle via the facilitator, then 200
//   GET /health          → liveness
//
// Config (environment only, never committed — see .env.example):
//   CCD_SELLER_ADDRESS   payTo address (base58check, testnet)
//   FACILITATOR_URL      self-hosted facilitator (default http://localhost:4021)
//                        or the FIZZL fallback https://concordium-facilitator.onrender.com/
//   SELLER_PORT          default 4020
//   SELLER_PRICE_MICRO_CCD  default 1000 (= 0.001 CCD)
//
// The 402 body is built with the SDK's own server scheme (parsePrice), and
// the fee-payer address is taken from the facilitator's /supported response
// so the buyer knows who sponsors the fee.
//
// Usage:
//   node src/seller.mjs
//   curl -i http://localhost:4020/data        # → 402
//
// Status: written against @x402/concordium v2.31.0 (imports + parsePrice
// verified 7 Dec 2026 — see README.md). NOT live-tested end-to-end: that
// needs funded testnet seller + facilitator accounts + faucet CCD.
import { createServer } from 'node:http';
import { HTTPFacilitatorClient } from '@x402/core/server';
import { CONCORDIUM_TESTNET_CAIP2, CCD_ASSET_IDENTIFIER } from '@x402/concordium';
import { ExactConcordiumScheme } from '@x402/concordium/exact/server';
import { loadEnv, requireEnv } from './env.mjs';

loadEnv();

export const NETWORK = CONCORDIUM_TESTNET_CAIP2;
export const PRICE_MICRO_CCD = process.env.SELLER_PRICE_MICRO_CCD ?? '1000'; // 0.001 CCD
export const RESOURCE_PATH = '/data';

const payTo = requireEnv(
  'CCD_SELLER_ADDRESS',
  'Testnet seller account address (create one in the Concordium Wallet for Web, testnet)',
);
const facilitatorUrl = process.env.FACILITATOR_URL ?? 'http://localhost:4021';
const port = Number(process.env.SELLER_PORT ?? 4020);

const serverScheme = new ExactConcordiumScheme();
const facilitator = new HTTPFacilitatorClient({ url: facilitatorUrl });

const DATA = {
  feed: 'verified-vault demo market feed',
  network: 'Concordium testnet',
  items: [
    { symbol: 'CCD', note: 'paid for with x402, exact scheme, CCD native' },
    { symbol: 'NEAR', note: 'vault decisions are badge-gated, see packages/verifier' },
  ],
};

/** Build the 402 accepts entry, with the facilitator's fee payer if known. */
export async function buildAccepts(resourceUrl) {
  const { amount, asset } = await serverScheme.parsePrice(
    { amount: PRICE_MICRO_CCD, asset: CCD_ASSET_IDENTIFIER },
    NETWORK,
  );
  let feePayer;
  try {
    const supported = await facilitator.getSupported();
    const kind = supported?.kinds?.find(
      (k) => k.scheme === 'exact' && k.network === NETWORK,
    );
    feePayer = kind?.extra?.feePayer;
  } catch {
    // Facilitator unreachable at startup: still serve 402 without a fee
    // payer; the buyer then pays its own fee (documented fallback).
    feePayer = undefined;
  }
  return [
    {
      scheme: 'exact',
      network: NETWORK,
      amount,
      asset,
      payTo,
      maxAmountRequired: amount,
      resource: resourceUrl,
      description: 'Verified Vault demo market-data feed (testnet)',
      mimeType: 'application/json',
      maxTimeoutSeconds: 300,
      extra: feePayer ? { feePayer } : {},
    },
  ];
}

function sendJson(res, status, body, extraHeaders = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(payload),
    ...extraHeaders,
  });
  res.end(payload);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, { status: 'ok', network: NETWORK, payTo, facilitator: facilitatorUrl });
  }
  if (req.method !== 'GET' || url.pathname !== RESOURCE_PATH) {
    return sendJson(res, 404, { error: 'not found' });
  }

  const resourceUrl = `http://localhost:${port}${RESOURCE_PATH}`;
  const paymentHeader = req.headers['x-payment'];
  if (!paymentHeader) {
    const accepts = await buildAccepts(resourceUrl);
    return sendJson(res, 402, { x402Version: 2, accepts, error: 'Payment Required' });
  }

  let paymentPayload;
  try {
    paymentPayload = JSON.parse(Buffer.from(paymentHeader, 'base64').toString('utf8'));
  } catch {
    return sendJson(res, 400, { error: 'malformed X-Payment header (expected base64 JSON)' });
  }

  const accepts = await buildAccepts(resourceUrl);
  const requirements = accepts[0];
  try {
    const verified = await facilitator.verify(paymentPayload, requirements);
    if (!verified?.isValid) {
      return sendJson(res, 402, {
        x402Version: 2,
        accepts,
        error: verified?.invalidReason ?? 'payment verification failed',
      });
    }
    const settled = await facilitator.settle(paymentPayload, requirements);
    const paymentResponse = Buffer.from(JSON.stringify(settled)).toString('base64');
    return sendJson(res, 200, { ...DATA, settled }, { 'x-payment-response': paymentResponse });
  } catch (err) {
    console.error(err);
    return sendJson(res, 502, { error: `facilitator error: ${err.message ?? String(err)}` });
  }
});

server.listen(port, () => {
  console.log(`x402 seller listening on http://localhost:${port}${RESOURCE_PATH}`);
  console.log(`network:     ${NETWORK} (Concordium testnet)`);
  console.log(`payTo:       ${payTo}`);
  console.log(`price:       ${PRICE_MICRO_CCD} microCCD (0.001 CCD), exact scheme, CCD native`);
  console.log(`facilitator: ${facilitatorUrl}`);
});
