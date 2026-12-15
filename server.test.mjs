import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, generateDraft } from './server.mjs';

test('API failures show actionable errors without exposing provider details', async () => {
  for (const [status, code, expected] of [[401, 'invalid_api_key', /key is invalid/], [429, 'insufficient_quota', /credits\/quota/], [404, 'model_not_found', /Model ID/]]) {
    await assert.rejects(generateDraft({ brief: 'Example', language: 'English' }, {
      apiKey: 'test', model: 'test', request: async () => ({ ok: false, status, json: async () => ({ error: { code, message: 'private provider details' } }) })
    }), expected);
  }
});

test('Responses payload and draft validation', async () => {
  const draft = { 'website-title': 'Example', description: 'Services from brief.', comment: 'Introduction.' };
  const result = await generateDraft({ brief: 'Example services', language: 'English' }, {
    apiKey: 'test-key', model: 'test-model', request: async (url, options) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const payload = JSON.parse(options.body);
      assert.equal(payload.store, false);
      assert.equal(payload.text.format.strict, true);
      assert.equal(payload.model, 'test-model');
      return { ok: true, json: async () => ({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(draft) }] }] }) };
    }
  });
  assert.deepEqual(result, draft);
  await assert.rejects(generateDraft({ brief: 'x', language: 'English' }, {
    apiKey: 'test', model: 'test', request: async () => ({ ok: true, json: async () => ({ status: 'incomplete' }) })
  }), /incomplete/);
});

test('backend rejects websites, bad tokens and invalid input before calling OpenAI', async () => {
  let calls = 0;
  const server = createServer({ apiKey: 'test', model: 'test', token: 'local-token', request: async () => { calls++; throw new Error('unexpected'); } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/generate`;
    const headers = { Origin: `chrome-extension://${'a'.repeat(32)}`, Authorization: 'Bearer local-token', 'Content-Type': 'application/json' };
    assert.equal((await fetch(url, { method: 'POST', headers: { ...headers, Origin: 'https://example.com' }, body: '{}' })).status, 403);
    assert.equal((await fetch(url, { method: 'POST', headers: { ...headers, Authorization: 'Bearer wrong' }, body: '{}' })).status, 401);
    assert.equal((await fetch(url, { method: 'POST', headers, body: '{}' })).status, 400);
    assert.equal(calls, 0);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
