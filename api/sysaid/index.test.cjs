const assert = require('node:assert/strict');
const test = require('node:test');
const { createHandler } = require('./index.js');

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function context() {
  return {
    log: { error() {} },
  };
}

test('fetches all pages, requests only configured fields, and excludes ignored records', async () => {
  const requests = [];
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(input);
    requests.push({ url, init });

    if (url.pathname.endsWith('/access-tokens')) {
      return response({ token: 'test-token', tokenType: 'Bearer', expiresIn: 3600 });
    }

    const offset = Number(url.searchParams.get('offset'));
    const records =
      offset === 0
        ? Array.from({ length: 100 }, (_, index) => ({
            id: index + 1,
            statusClass: 'open',
          }))
        : [
            { id: 101, statusClass: 'closed' },
            { id: 102, statusClass: 'ignore' },
          ];
    return response(records);
  };
  const handler = createHandler({
    env: {
      SYSAID_ACCOUNT_ID: 'childrensaidnyc',
      SYSAID_CLIENT_ID: 'client-id',
      SYSAID_CLIENT_SECRET: 'client-secret',
    },
    fetchImpl,
  });
  const ctx = context();

  await handler(ctx, { method: 'GET' });

  assert.equal(ctx.res.status, 200);
  assert.equal(ctx.res.body.records.length, 101);
  assert.equal(ctx.res.body.records.some((record) => record.id === 102), false);

  const tokenRequest = requests[0];
  assert.equal(tokenRequest.url.pathname, '/connect/v1/access-tokens');
  assert.equal(tokenRequest.init.headers['x-sysaid-accountid'], 'childrensaidnyc');
  assert.deepEqual(JSON.parse(tokenRequest.init.body), {
    clientId: 'client-id',
    clientSecret: 'client-secret',
  });

  const searchRequests = requests.slice(1);
  assert.equal(searchRequests.length, 2);
  assert.deepEqual(
    searchRequests.map(({ url }) => url.searchParams.get('offset')),
    ['0', '100']
  );
  assert.equal(searchRequests[0].url.searchParams.get('srType'), 'change');
  assert.equal(searchRequests[0].url.searchParams.get('limit'), '100');
  assert.equal(searchRequests[0].url.searchParams.get('sort_by'), 'id');
  assert.deepEqual(searchRequests[0].url.searchParams.getAll('expand'), []);
  assert.match(
    searchRequests[0].url.searchParams.get('fields'),
    /sr_cust_fac_wt_start,sr_cust_fac_wt_end,sr_cust_downtime/
  );
  assert.equal(searchRequests[0].init.headers.Authorization, 'Bearer test-token');
});

test('returns a configuration error without making a SysAid request', async () => {
  let requestCount = 0;
  const handler = createHandler({
    env: {},
    fetchImpl: async () => {
      requestCount += 1;
      return response({});
    },
  });
  const ctx = context();

  await handler(ctx, { method: 'GET' });

  assert.equal(ctx.res.status, 500);
  assert.match(ctx.res.body.error, /SYSAID_ACCOUNT_ID/);
  assert.equal(requestCount, 0);
});

test('does not expose SysAid error response bodies to callers', async () => {
  const handler = createHandler({
    env: {
      SYSAID_ACCOUNT_ID: 'childrensaidnyc',
      SYSAID_CLIENT_ID: 'client-id',
      SYSAID_CLIENT_SECRET: 'client-secret',
    },
    fetchImpl: async () => response({ message: 'private upstream detail' }, 401),
  });
  const ctx = context();

  await handler(ctx, { method: 'GET' });

  assert.equal(ctx.res.status, 502);
  assert.equal(
    ctx.res.body.error,
    'SysAid rejected the configured credentials or permissions.'
  );
  assert.doesNotMatch(JSON.stringify(ctx.res.body), /private upstream detail|client-secret/);
});
