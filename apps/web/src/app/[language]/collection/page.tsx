import { getCollectionOwner, isCollectionAuthConfigured } from '@/lib/auth/collection-auth';
import { listCollections } from '@/lib/collection/service';
import { getLanguage } from '@/lib/translate';

import { createCollection, signOut } from './actions';
import { ImportPreview } from './ImportPreview';

export default async function CollectionsPage({ searchParams }: { searchParams: Promise<{ login?: string, error?: string }> }) {
  const language = await getLanguage();
  const query = await searchParams;
  const owner = await getCollectionOwner();
  const collections = owner ? await listCollections() : [];

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">My collections</h1>
        {owner && <form action={signOut}><button className="underline" type="submit">Sign out</button></form>}
      </div>
      {query.login === 'failed' && <p role="alert" className="mt-4">Sign-in failed. Please try again.</p>}
      {query.error === 'name' && <p role="alert" className="mt-4">Enter a collection name between 1 and 80 characters.</p>}
      {owner ? (
        <>
          <form action={createCollection} className="my-8 flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-2">
              Collection name
              <input className="rounded-lg border border-current px-4 py-2" name="name" required maxLength={80}/>
            </label>
            <button type="submit" className="rounded-lg bg-foreground px-4 py-2 text-background">Create collection</button>
          </form>
          {collections.length === 0 ? <p>You do not have a collection yet.</p> : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {collections.map((collection) => (
                <li key={collection.id} className="rounded-xl border border-current/20 p-5">
                  <h2 className="text-lg font-medium">{collection.name}</h2>
                  <p>{collection._count.items} entries</p>
                </li>
              ))}
            </ul>
          )}
          <ImportPreview/>
        </>
      ) : isCollectionAuthConfigured(language) ? (
        <a className="mt-8 inline-block rounded-lg bg-foreground px-4 py-3 text-background" href="/auth/login">Sign in with BrickNinja</a>
      ) : (
        <p className="mt-6">Sign-in is not configured in this environment.</p>
      )}
    </main>
  );
}
