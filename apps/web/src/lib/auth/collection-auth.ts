import 'server-only';

import type { Language } from '@brickcatalog/database';
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

import { collectionDb } from '@/lib/collection/db';
import { getBaseUrl } from '@/lib/url';

const sessionCookie = '__Host-bc-collection-session';
const stateCookie = '__Host-bc-collection-state';
const sessionSeconds = 30 * 24 * 60 * 60;
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const;

const random = () => randomBytes(32).toString('base64url');
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const challenge = (value: string) => createHash('sha256').update(value).digest('base64url');
const validToken = (value: string | undefined): value is string => !!value && /^[A-Za-z0-9_-]{43}$/.test(value);

function config(language: Language) {
  const url = process.env.BN2ME_URL;
  const clientId = process.env.BN2ME_CLIENT_ID;
  const secret = process.env.BN2ME_CLIENT_SECRET;
  if (!url || !clientId || !secret) return null;
  const issuer = new URL(url);
  const base = getBaseUrl(language);
  if (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.pathname !== '/' ||
      issuer.search || issuer.hash || base.protocol !== 'https:') return null;
  return { issuer: issuer.origin, clientId, secret, callback: new URL('/auth/callback', base).href };
}

export function isCollectionAuthConfigured(language: Language) {
  return config(language) !== null;
}

function returnToCollection(language: Language, failed = false) {
  const url = new URL('/collection', getBaseUrl(language));
  if (failed) url.searchParams.set('login', 'failed');
  const response = NextResponse.redirect(url, 303);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.cookies.set(stateCookie, '', { ...cookieOptions, maxAge: 0 });
  return response;
}

export async function beginCollectionLogin(language: Language) {
  const settings = config(language);
  if (!settings) return returnToCollection(language, true);

  const state = random();
  const verifier = random();
  await collectionDb().collectionAuthRequest.create({ data: {
    stateHash: hash(state), verifier, issuer: settings.issuer, redirectUri: settings.callback,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000)
  } });

  const authorize = new URL('/oauth2/authorize', settings.issuer);
  authorize.search = new URLSearchParams({
    client_id: settings.clientId, response_type: 'code', redirect_uri: settings.callback,
    scope: 'identify', state, code_challenge: challenge(verifier), code_challenge_method: 'S256'
  }).toString();
  const response = NextResponse.redirect(authorize, 303);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  response.cookies.set(stateCookie, state, { ...cookieOptions, maxAge: 600 });
  return response;
}

export async function finishCollectionLogin(language: Language, request: Request) {
  const settings = config(language);
  const params = new URL(request.url).searchParams;
  const code = params.get('code');
  const state = params.get('state') ?? undefined;
  const browser = await cookies();
  const fail = () => returnToCollection(language, true);
  if (!settings || !code || !validToken(state) || state !== browser.get(stateCookie)?.value ||
      params.get('iss') !== settings.issuer || params.has('error')) return fail();

  try {
    // Deletion consumes the request atomically. Concurrent callbacks cannot replay it.
    const pending = await collectionDb().collectionAuthRequest.delete({ where: { stateHash: hash(state) } });
    if (pending.expiresAt <= new Date() || pending.issuer !== settings.issuer ||
        pending.redirectUri !== settings.callback) return fail();

    const tokenResponse = await fetch(new URL('/api/token', settings.issuer), {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: 'Basic ' + Buffer.from(settings.clientId + ':' + settings.secret).toString('base64')
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code', client_id: settings.clientId, code,
        redirect_uri: settings.callback, code_verifier: pending.verifier
      })
    });
    if (!tokenResponse.ok) return fail();
    const token: unknown = await tokenResponse.json();
    if (!token || typeof token !== 'object' || !('access_token' in token) ||
        typeof token.access_token !== 'string' || !token.access_token ||
        !('token_type' in token) || typeof token.token_type !== 'string' ||
        token.token_type.toLowerCase() !== 'bearer') return fail();

    const userResponse = await fetch(new URL('/api/user', settings.issuer), {
      headers: { Authorization: 'Bearer ' + token.access_token },
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000)
    });
    if (!userResponse.ok) return fail();
    const identity: unknown = await userResponse.json();
    if (!identity || typeof identity !== 'object' || !('sub' in identity) ||
        typeof identity.sub !== 'string' || !identity.sub || identity.sub.length > 255 ||
        !('user' in identity) || !identity.user || typeof identity.user !== 'object' ||
        !('id' in identity.user) || identity.user.id !== identity.sub) return fail();

    const session = random();
    const expiresAt = new Date(Date.now() + sessionSeconds * 1000);
    const old = browser.get(sessionCookie)?.value;
    const authIssuer = settings.issuer;
    const authSubject = identity.sub;
    await collectionDb().$transaction(async (tx) => {
      const owner = await tx.collectionOwner.upsert({
        where: { authIssuer_authSubject: { authIssuer, authSubject } },
        create: { authIssuer, authSubject }, update: {}, select: { id: true }
      });
      if (validToken(old)) await tx.collectionSession.deleteMany({ where: { tokenHash: hash(old) } });
      await tx.collectionSession.create({ data: { tokenHash: hash(session), ownerId: owner.id, expiresAt } });
    });
    const response = returnToCollection(language);
    response.cookies.set(sessionCookie, session, { ...cookieOptions, maxAge: sessionSeconds });
    return response;
  } catch {
    // Do not log authorization codes, tokens, credentials or provider response bodies.
    return fail();
  }
}

export async function getCollectionOwner() {
  const session = (await cookies()).get(sessionCookie)?.value;
  if (!validToken(session)) return null;
  const row = await collectionDb().collectionSession.findFirst({
    where: { tokenHash: hash(session), expiresAt: { gt: new Date() } },
    select: { owner: { select: { id: true, preferredCurrency: true } } }
  });
  return row?.owner ?? null;
}

export async function logoutCollection() {
  const browser = await cookies();
  const session = browser.get(sessionCookie)?.value;
  if (validToken(session)) await collectionDb().collectionSession.deleteMany({ where: { tokenHash: hash(session) } });
  browser.set(sessionCookie, '', { ...cookieOptions, maxAge: 0 });
}
