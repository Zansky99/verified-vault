// Minimal spend-decision API for the vault agent (no dependencies).
//   POST /v1/spend-decision  {recipient, badge, allowlist?} -> {decision, reasons, verdict}
//   GET  /health             -> {ok: true}
// The allowlist defaults to the NEAR vault's demo allowlist; pass an
// explicit allowlist per request to mirror the on-chain policy.
// Every decision is appended to data/audit.jsonl.
import { createServer } from 'node:http';
import { decideSpend } from './verifier.mjs';
import { recordDecision } from './audit.mjs';

const PORT = Number(process.env.VERIFIER_PORT ?? 8787);
const DEFAULT_ALLOWLIST = (process.env.VERIFIER_ALLOWLIST ?? 'api-provider.testnet')
  .split(',').map((s) => s.trim()).filter(Boolean);

function send(res, status, obj) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(obj, null, 2));
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true });
    if (req.method === 'POST' && req.url === '/v1/spend-decision') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      const result = await decideSpend({
        recipient: body.recipient,
        badge: body.badge ?? null,
        allowlist: body.allowlist ?? DEFAULT_ALLOWLIST,
        network: body.network,
      });
      await recordDecision({ recipient: body.recipient, ...result.verdict, decision: result.decision, reasons: result.reasons });
      return send(res, 200, result);
    }
    return send(res, 404, { error: 'not_found' });
  } catch (err) {
    return send(res, 500, { error: String(err?.message ?? err) });
  }
});

server.listen(PORT, () => console.log(`verified-vault verifier listening on http://127.0.0.1:${PORT}`));
