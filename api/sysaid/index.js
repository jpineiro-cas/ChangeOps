const PAGE_SIZE = 100;
const SERVICE_RECORD_FIELDS = [
  'id',
  'srType',
  'status',
  'statusClass',
  'title',
  'description',
  'changeCategory',
  'insertTime',
  'updateTime',
  'closeTime',
  'primaryCategory',
  'secondaryCategory',
  'thirdLevelCategory',
  'assignedGroup',
  'assignee',
  'requestUser',
  'submitUser',
  'responsibleManager',
  'sr_cust_fac_wt_start',
  'sr_cust_fac_wt_end',
  'sr_cust_downtime',
];

class SysAidHttpError extends Error {
  constructor(status) {
    super(`SysAid returned HTTP ${status}`);
    this.status = status;
  }
}

class ConfigurationError extends Error {}

function getConfiguration(env) {
  const accountId = env.SYSAID_ACCOUNT_ID;
  const clientId = env.SYSAID_CLIENT_ID;
  const clientSecret = env.SYSAID_CLIENT_SECRET;

  if (!accountId || !clientId || !clientSecret) {
    throw new ConfigurationError(
      'SysAid is not configured. Set SYSAID_ACCOUNT_ID, SYSAID_CLIENT_ID, and SYSAID_CLIENT_SECRET.'
    );
  }

  if (!/^[a-z0-9-]+$/i.test(accountId)) {
    throw new ConfigurationError('SYSAID_ACCOUNT_ID contains unsupported characters.');
  }

  return { accountId, clientId, clientSecret };
}

async function getAccessToken({ accountId, clientId, clientSecret }, fetchImpl) {
  const response = await fetchImpl(
    `https://${accountId}.sysaidit.com/connect/v1/access-tokens`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-sysaid-accountid': accountId,
      },
      body: JSON.stringify({ clientId, clientSecret }),
    }
  );

  if (!response.ok) {
    throw new SysAidHttpError(response.status);
  }

  const body = await response.json();
  if (typeof body.token !== 'string' || body.token.length === 0) {
    throw new Error('SysAid returned an invalid access token response.');
  }

  return body.token;
}

async function fetchServiceRecords({ accountId, token }, fetchImpl) {
  const records = [];
  const endpoint = `https://${accountId}.sysaidit.com/connect/v1/service-records/search`;

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const url = new URL(endpoint);
    url.searchParams.set('srType', 'change');
    url.searchParams.set('fields', SERVICE_RECORD_FIELDS.join(','));
    url.searchParams.set('sort_by', 'id');
    url.searchParams.set('sort_dir', 'asc');
    url.searchParams.set('limit', String(PAGE_SIZE));
    url.searchParams.set('offset', String(offset));

    const response = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) {
      throw new SysAidHttpError(response.status);
    }

    const page = await response.json();
    if (
      !Array.isArray(page) ||
      page.some((record) => record === null || typeof record !== 'object' || Array.isArray(record))
    ) {
      throw new Error('SysAid returned an invalid service-record response.');
    }

    records.push(...page.filter((record) => record.statusClass !== 'ignore'));
    if (page.length < PAGE_SIZE) {
      return records;
    }
  }
}

function createHandler({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function handler(context, req) {
    if (req.method !== 'GET') {
      context.res = {
        status: 405,
        headers: { Allow: 'GET', 'Cache-Control': 'no-store' },
        body: { error: 'Method not allowed.' },
      };
      return;
    }

    try {
      const config = getConfiguration(env);
      const token = await getAccessToken(config, fetchImpl);
      const records = await fetchServiceRecords(
        { accountId: config.accountId, token },
        fetchImpl
      );

      context.res = {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
        body: { fetchedAt: new Date().toISOString(), records },
      };
    } catch (error) {
      const status = error instanceof ConfigurationError ? 500 : 502;
      const message =
        error instanceof ConfigurationError
          ? error.message
          : error instanceof SysAidHttpError && (error.status === 401 || error.status === 403)
            ? 'SysAid rejected the configured credentials or permissions.'
            : 'SysAid service records could not be retrieved.';

      context.log.error('SysAid service-record retrieval failed', {
        errorName: error instanceof Error ? error.name : 'UnknownError',
        upstreamStatus: error instanceof SysAidHttpError ? error.status : undefined,
      });

      context.res = {
        status,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
        body: { error: message },
      };
    }
  };
}

module.exports = createHandler();
module.exports.createHandler = createHandler;
module.exports.fetchServiceRecords = fetchServiceRecords;
