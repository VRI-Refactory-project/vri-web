import { ApiError, api, describeError, setAuthToken, setRefreshHandler } from './api';

const res = (status: number, body: unknown = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: 'err',
  json: async () => body,
});

describe('api token refresh', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setAuthToken(null);
    setRefreshHandler(null);
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(res(401, { detail: 'expired' }))
      .mockResolvedValueOnce(res(200, { ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    setAuthToken('old');
    const handler = vi.fn().mockResolvedValue('new');
    setRefreshHandler(handler);

    await expect(api('/api/v1/auth/me/')).resolves.toEqual({ ok: true });

    expect(handler).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer new');
  });

  it('throws the 401 when the refresh fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res(401, { detail: 'expired' })));
    setAuthToken('old');
    setRefreshHandler(vi.fn().mockResolvedValue(null));

    await expect(api('/api/v1/auth/me/')).rejects.toMatchObject({ status: 401 });
  });

  it('does not try to refresh for auth endpoints such as login', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res(401, { detail: 'bad credentials' })));
    setAuthToken('old');
    const handler = vi.fn().mockResolvedValue('new');
    setRefreshHandler(handler);

    await expect(api('/api/v1/auth/login/', { method: 'POST' })).rejects.toMatchObject({
      status: 401,
    });
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('describeError', () => {
  it('keeps the server message when it is meant for people', () => {
    expect(describeError(new ApiError(400, 'That email is already registered.'))).toBe(
      'That email is already registered.',
    );
  });

  it('does not show the server\'s built-in "no match" wording', () => {
    const message = describeError(
      new ApiError(404, 'No InterpreterProfile matches the given query.'),
    );

    expect(message).toBe('We could not find that. It may have been removed.');
  });

  it('does not show the server\'s "method not allowed" wording', () => {
    expect(describeError(new ApiError(405, 'Method "POST" not allowed.'))).toBe(
      'That action is not available yet.',
    );
  });

  it('says the server could not be reached for anything else', () => {
    expect(describeError(new TypeError('Failed to fetch'))).toMatch(/could not reach the server/);
  });
});
