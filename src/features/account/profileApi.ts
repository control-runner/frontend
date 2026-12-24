import type { Profile, ProfileApi } from '@/entities/profile/profile';
import { fetchWithTimeout } from '@/shared/fetchWithTimeout';

export function profileApi(baseURL: string, cookie: string): ProfileApi {
  const url = baseURL + '/api/profiles';
  const headers = { Cookie: cookie };
  const credentials = 'omit';
  return {
    async list() {
      const { status, body } = await fetchWithTimeout(
        url,
        { headers, credentials },
        10000,
      );
      if (status !== 200) return { status };
      const { profiles } = JSON.parse(body) as { profiles: Profile[] };
      return { status, profiles };
    },
    async put({ id, name, tvs, version }) {
      const { status, body } = await fetchWithTimeout(
        url + '/' + id,
        {
          method: 'PUT',
          credentials,
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            version,
            tvs: tvs.map(({ id, brandId, name, host, isDefault }) => ({
              id,
              brandId,
              name,
              host,
              isDefault,
            })),
          }),
        },
        10000,
      );
      if (status !== 200) return { status };
      const result = JSON.parse(body) as { version: number };
      return { status, version: result.version };
    },
    async remove(id) {
      const { status } = await fetchWithTimeout(
        url + '/' + id,
        {
          method: 'DELETE',
          credentials,
          headers,
        },
        10000,
      );
      return { status };
    },
  };
}
