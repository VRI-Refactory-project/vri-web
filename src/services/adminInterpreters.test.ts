import { listInterpreters } from './adminInterpreters';

describe('adminInterpreters service', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('preserves every specialisation returned by the admin endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => [
        {
          id: 3,
          user_id: 18,
          full_name: 'Rita Nambasa',
          phone_number: '',
          email: null,
          verification_status: 'INACTIVE',
          specialisations: ['MEDICAL', 'LEGAL', 'OTHER'],
          specialisation_other: 'Agriculture',
          certification_count: 0,
          created_at: '2026-11-24T08:00:00Z',
        },
      ],
    });
    vi.stubGlobal('fetch', fetchMock);

    const [interpreter] = await listInterpreters();

    expect(interpreter.specialisations).toEqual(['MEDICAL', 'LEGAL', 'OTHER']);
    expect(interpreter.specialisationOther).toBe('Agriculture');
  });
});
