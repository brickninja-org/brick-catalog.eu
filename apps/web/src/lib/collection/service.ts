import 'server-only';

import { getCollectionOwner } from '@/lib/auth/collection-auth';
import { collectionDb } from './db';

async function requireOwner() {
  const owner = await getCollectionOwner();
  if (!owner) throw new Error('Authentication required');
  return owner;
}

export async function listCollections() {
  const { id: ownerId } = await requireOwner();
  return collectionDb().collection.findMany({
    where: { ownerId },
    select: { id: true, name: true, _count: { select: { items: true } } },
    orderBy: [{ name: 'asc' }, { id: 'asc' }]
  });
}

export async function addCollection(name: string) {
  const { id: ownerId } = await requireOwner();
  const normalized = name.trim();
  if (!normalized || normalized.length > 80) throw new Error('Invalid collection name');
  return collectionDb().collection.create({ data: { ownerId, name: normalized }, select: { id: true } });
}
