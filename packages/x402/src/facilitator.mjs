// Self-hosted x402 facilitator for Concordium testnet.
//
// The facilitator verifies a partially-signed V1 sponsored transaction
// (built by the buyer), adds the sponsor's signature (paying the CCD fee),
// submits it, and waits for finalization — so the buyer agent never needs
// to hold CCD for fees.
//
// Endpoints (x402 facilitator HTTP API):
//   GET  /supported  — payment kinds + fee payer (sponsor) address
//   POST /verify     — { paymentPayload, paymentRequirements }
//   POST /settle     — { paymentPayload, paymentRequirements }
//
// Config (environment only, never committed — see .env.example):
//   CCD_FACILITATOR_ADDRESS      sponsor account (base58check, testnet)
//   CCD_FACILITATOR_PRIVATE_KEY  sponsor signing key (env var only)
//   FACILITATOR_PORT             default 4021
//
// Usage:
//   node src/facilitator.mjs
//
// Status: code written against @x402/concordium v2.31.0 (imports verified
// 7 Dec 2026 — see README.md). NOT live-tested end-to-end: that needs a
// funded testnet sponsor account + faucet CCD. Do NOT point this at mainnet.
import { createServer } from 'node:http';
import { x402Facilitator } from '@x402/core/facilitator';
import {
  CONCORDIUM_TESTNET_CAIP2,
  getConcordiumGrpcUrl,
  parseGrpcUrl,
  toConcordiumFacilitatorSigner,
} from '@x402/concordium';
import { ExactConcordiumScheme } from '@x402/concordium/exact/facilitator';
import { loadEnv, requireEnv } from './env.mjs';

loadEnv();

const sponsorAddress = requireEnv(
  'CCD_FACILITATOR_ADDRESS',
  'Testnet sponsor account address (create one in the Concordium Wallet for Web, testnet, and fund it from the faucet)',
);
const sponsorPrivateKey = requireEnv(
  'CCD_FACILITATOR_PRIVATE_KEY',
  'Sponsor account private key — export it from the wallet into the environment, never into a file',
);
const port = Number(process.env.FACILITATOR_PORT ?? 4021);

const [host, grpcPort] = parseGrpcUrl(getConcordiumGrpcUrl(CONCORDIUM_TESTNET_CAIP2));
const sponsorSigner = toConcordiumFacilitatorSigner(sponsorAddress, sponsorPrivateKey, {
  host,
  port: grpcPort,
  useTls: true,
  network: CONCORDIUM_TESTNET_CAIP2,
});

const facilitator = new x402Facilitator();
facilitator.register(CONCORDIUM_TESTNET_CAIP2, new ExactConcordiumScheme({ signer: sponsorSigner }));

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) });
  res.end(payload);
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/supported') {
      return sendJson(res, 200, await facilitator.getSupported());
    }
    if (req.method === 'POST' && (req.url === '/verify' || req.url === '/settle')) {
      const { paymentPayload, paymentRequirements } = await readJson(req);
      if (!paymentPayload || !paymentRequirements) {
        return sendJson(res, 400, { error: 'expected { paymentPayload, paymentRequirements }' });
      }
      const result =
        req.url === '/verify'
          ? await facilitator.verify(paymentPayload, paymentRequirements)
          : await facilitator.settle(paymentPayload, paymentRequirements);
      return sendJson(res, 200, result);
    }
    if (req.method === 'GET' && req.url === '/health') {
      return sendJson(res, 200, { status: 'ok', network: CONCORDIUM_TESTNET_CAIP2, sponsor: sponsorAddress });
    }
    return sendJson(res, 404, { error: 'not found' });
  } catch (err) {
    console.error(err);
    return sendJson(res, 500, { error: err.message ?? String(err) });
  }
});

server.listen(port, () => {
  console.log(`x402 facilitator (self-hosted) listening on http://localhost:${port}`);
  console.log(`network:  ${CONCORDIUM_TESTNET_CAIP2} (Concordium testnet)`);
  console.log(`sponsor:  ${sponsorAddress}`);
  console.log('endpoints: GET /supported, POST /verify, POST /settle, GET /health');
});
