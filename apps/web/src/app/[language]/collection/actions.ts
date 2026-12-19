'use server';

import { redirect } from 'next/navigation';

import { logoutCollection } from '@/lib/auth/collection-auth';
import { addCollection } from '@/lib/collection/service';

export async function createCollection(form: FormData) {
  const name = form.get('name');
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
    redirect('/collection?error=name');
  }
  await addCollection(name);
  redirect('/collection');
}

export async function signOut() {
  await logoutCollection();
  redirect('/collection');
}
