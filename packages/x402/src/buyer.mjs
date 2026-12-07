// x402 buyer (client) on Concordium testnet.
//
// Buys the seller's demo feed:
//   1. GET the resource → expect 402 with accepts
//   2. Pick the exact-scheme / Concordium-testnet requirement
//   3. Build + sign the payment payload with the buyer's Concordium key
//      (ExactConcordiumScheme client, @x402/concordium v2.31.0)
//   4. Retry with X-Payment header → 200 + settlement receipt
//
// Config (environment only, never committed — see .env.example):
//   CCD_BUYER_ADDRESS      buyer account (base58check, testnet)
//   CCD_BUYER_PRIVATE_KEY  buyer signing key (env var only)
//   SELLER_URL             default http://localhost:4020/data
//
// The buyer pays the 0.001 CCD price; the *fee* is sponsored by the
// facilitator named in the 402 (extra.feePayer), so the buyer needs price
// + a little extra only for the transfer itself, not for gas.
//
// Usage:
//   node src/buyer.mjs [resource-url]
//
// Status: written against @x402/concordium v2.31.0 (imports verified
// 7 Dec 2026 — see README.md). NOT live-tested end-to-end: that needs
// funded testnet buyer + seller + facilitator accounts + faucet CCD.
import { AccountAddress, buildBasicAccountSigner } from '@concordium/web-sdk';
import { CONCORDIUM_TESTNET_CAIP2, getExplorerTxUrl } from '@x402/concordium';
import { ExactConcordiumScheme } from '@x402/concordium/exact/client';
import { loadEnv, requireEnv } from './env.mjs';

loadEnv();

const buyerAddress = requireEnv(
  'CCD_BUYER_ADDRESS',
  'Testnet buyer account address (create one in the Concordium Wallet for Web, testnet, and fund it from the faucet)',
);
const buyerPrivateKey = requireEnv(
  'CCD_BUYER_PRIVATE_KEY',
  'Buyer account private key — export it from the wallet into the environment, never into a file',
);
const sellerUrl = process.argv[2] ?? process.env.SELLER_URL ?? 'http://localhost:4020/data';

const signer = {
  accountAddress: AccountAddress.fromBase58(buyerAddress),
  signer: buildBasicAccountSigner(buyerPrivateKey),
};
const scheme = new ExactConcordiumScheme(signer);

console.log(`GET ${sellerUrl}`);
let res = await fetch(sellerUrl);
if (res.status !== 402) {
  console.log(`Unexpected status ${res.status} (expected 402 Payment Required):`);
  console.log(await res.text());
  process.exit(1);
}
const paymentRequired = await res.json();
const requirements = (paymentRequired.accepts ?? []).find(
  (a) => a.scheme === 'exact' && a.network === CONCORDIUM_TESTNET_CAIP2,
);
if (!requirements) {
  console.log('No exact-scheme Concordium testnet requirement in 402 response:');
  console.log(JSON.stringify(paymentRequired, null, 2));
  process.exit(1);
}
console.log(
  `402: pay ${requirements.amount} ${requirements.asset} to ${requirements.payTo} ` +
    `(fee payer: ${requirements.extra?.feePayer ?? 'none — buyer pays own fee'})`,
);

const { x402Version, payload } = await scheme.createPaymentPayload(2, requirements);
const paymentPayload = { x402Version, payload };
console.log('Payment payload built + signed by buyer (partially-signed V1 tx).');

res = await fetch(sellerUrl, {
  headers: {
    'x-payment': Buffer.from(JSON.stringify(paymentPayload)).toString('base64'),
    accept: 'application/json',
  },
});
const body = await res.text();
console.log(`\nHTTP ${res.status}`);
console.log(body);
if (res.status === 200) {
  const parsed = JSON.parse(body);
  const txHash = parsed?.settled?.transaction ?? parsed?.settled?.txHash ?? parsed?.settled?.hash;
  if (txHash) {
    console.log(`\nExplorer: ${getExplorerTxUrl(CONCORDIUM_TESTNET_CAIP2, txHash) ?? txHash}`);
  }
  const paymentResponse = res.headers.get('x-payment-response');
  if (paymentResponse) console.log(`X-Payment-Response: ${paymentResponse}`);
}
