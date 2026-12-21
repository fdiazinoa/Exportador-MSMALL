const test = require('node:test');
const assert = require('node:assert/strict');
for (const [name, exports] of Object.entries({
  logger: { info() {} },
  webServiceAuth: { withAuthenticatedRequest: (_, callback) => callback('test') },
  configLoader: { load: () => ({ webServices: { demo: { baseUrl: 'https://example.invalid', chunkSize: 2 } } }) },
})) {
  const id = require.resolve('../src/' + name);
  require.cache[id] = { id, loaded: true, exports };
}
const uploader = require('../src/webServiceUploader');
async function send(mappedData, salesPeriod) {
  const sent = [];
  uploader._postJson = async (_, payload) => sent.push(payload.meta);
  await uploader.uploadRows({ job: { name: 'test', salesPeriod }, serverName: 'demo', mappedData });
  return sent;
}
test('period and counts across chunks and empty batches', async () => {
  const period = { start: '2026-01-01', end: '2026-01-03' };
  const parts = await send([{}, {}, {}], period);
  assert.deepEqual(parts.map(p => [p.chunk_index, p.row_count, p.batch_row_count]), [[1,2,3],[2,1,3]]);
  assert.ok(parts.every(p => p.requested_start_date === period.start && p.requested_end_date === period.end));
  assert.equal((await send([], period))[0].requested_end_date, period.end);
});
test('never infer period from rows or malformed dates', async () => {
  for (const period of [undefined, { start: '2026-02-30', end: '2026-03-01' }]) {
    assert.equal((await send([{ fecha_venta: '2026-01-01' }], period))[0].requested_start_date, undefined);
  }
});
