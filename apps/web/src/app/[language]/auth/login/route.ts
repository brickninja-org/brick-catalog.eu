import { beginCollectionLogin } from '@/lib/auth/collection-auth';
import { getLanguage } from '@/lib/translate';

export async function GET() {
  return beginCollectionLogin(await getLanguage());
}
