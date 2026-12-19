import { finishCollectionLogin } from '@/lib/auth/collection-auth';
import { getLanguage } from '@/lib/translate';

export async function GET(request: Request) {
  return finishCollectionLogin(await getLanguage(), request);
}
