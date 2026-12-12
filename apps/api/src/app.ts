// The team API. Everything here is settings and counts; there is no route that
// accepts a khata entry, a bill or an amount, and the schema has nowhere to put one.
//
// Auth is a device token: a random secret made when someone creates a team or
// joins with an invite code, shown to that device once, stored here only as a
// SHA-256 hash. It says "this device was let in", not who is holding it.

import { createHash, randomBytes, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { CONNECTORS, libraryMetas } from '@kural/skills';
import { cleanConfigPatch, cleanName, emptyConfig, inviteCode, normaliseCode } from '@kural/team';
import type { Member, Role, SyncPayload } from '@kural/team';
import type { Store } from './store.ts';

export interface Options {
  /** Browser origins allowed to call the API (the Flow app and the admin panel). */
  origins: string[];
  now?: () => Date;
}

const hash = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');
const newToken = () => `flw_${randomBytes(32).toString('base64url')}`;
const INVITE_DAYS = 7;
const day = (d: Date) => d.toISOString().slice(0, 10);

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Authed = Request & { member: Member };

export function createApp(store: Store, opts: Options) {
  const now = opts.now ?? (() => new Date());
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '300kb' }));

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (opts.origins.includes(origin) || opts.origins.includes('*'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') return void res.status(204).end();
    next();
  });

  const auth = (role?: Role) => async (req: Request, _res: Response, next: NextFunction) => {
    const m = /^Bearer (flw_[A-Za-z0-9_-]{20,})$/.exec(req.headers.authorization ?? '');
    const member = m ? await store.memberByToken(hash(m[1])) : null;
    if (!member) throw new HttpError(401, 'This device is not part of a team. Join again with an invite code.');
    if (role === 'owner' && member.role !== 'owner') throw new HttpError(403, 'Only the shop owner can change this.');
    (req as Authed).member = member;
    next();
  };
  const me = (req: Request) => (req as Authed).member;

  async function sync(member: Member): Promise<SyncPayload> {
    const [team, cfg] = await Promise.all([store.team(member.teamId), store.config(member.teamId)]);
    if (!team || !cfg) throw new HttpError(404, 'This team no longer exists.');
    return { team, member, config: cfg.config, version: cfg.version, updatedAt: cfg.updatedAt };
  }

  app.get('/health', (_req, res) => {
    res.json({ ok: true, store: store.kind, keeps: 'team settings and usage counts only' });
  });

  /** Creates a team. The caller becomes its owner and gets the owner token, once. */
  app.post('/v1/teams', async (req, res) => {
    const name = cleanName(req.body?.name);
    const ownerName = cleanName(req.body?.ownerName);
    if (!name || !ownerName) throw new HttpError(400, 'Give the shop name and your name.');
    const config = emptyConfig();
    // Start from what the owner's phone already has, if it sent it.
    if (req.body?.config !== undefined) {
      const r = cleanConfigPatch(req.body.config, config, now());
      if (!r.ok) throw new HttpError(400, r.error);
      Object.assign(config, r.config);
    }
    if (!config.profile.business) config.profile.business = name;
    const token = newToken();
    const { member } = await store.createTeam({ teamId: randomUUID(), name, memberId: randomUUID(), ownerName, tokenHash: hash(token), config });
    res.status(201).json({ token, ...(await sync(member)) });
  });

  /** Joins a team with an invite code. Each code works once. */
  app.post('/v1/join', async (req, res) => {
    const code = normaliseCode(req.body?.code);
    const name = cleanName(req.body?.name);
    if (!code || !name) throw new HttpError(400, 'Type the 8-letter invite code and your name.');
    const token = newToken();
    const joined = await store.join({ code, memberId: randomUUID(), name, tokenHash: hash(token), now: now() });
    if (!joined) throw new HttpError(404, 'That code is wrong, already used, or more than a week old. Ask the owner for a new one.');
    res.status(201).json({ token, ...(await sync(joined.member)) });
  });

  /** What every phone and desktop in the team pulls. */
  app.get('/v1/sync', auth(), async (req, res) => {
    await store.touch(me(req).id);
    res.json(await sync(me(req)));
  });

  /** Changes part of the team settings. `version` must be the one last pulled. */
  app.put('/v1/config', auth('owner'), async (req, res) => {
    const teamId = me(req).teamId;
    const current = await store.config(teamId);
    if (!current) throw new HttpError(404, 'This team no longer exists.');
    const expected = Number(req.body?.version);
    if (expected !== current.version) {
      throw new HttpError(409, 'Someone else changed the settings just now. Your screen has been refreshed; make the change again.');
    }
    const r = cleanConfigPatch(req.body?.patch, current.config, now());
    if (!r.ok) throw new HttpError(400, r.error);
    const saved = await store.saveConfig(teamId, r.config, expected);
    if (!saved) throw new HttpError(409, 'Someone else changed the settings just now. Make the change again.');
    res.json(await sync(me(req)));
  });

  app.get('/v1/members', auth('owner'), async (req, res) => {
    res.json({ members: await store.members(me(req).teamId) });
  });

  app.delete('/v1/members/:id', auth('owner'), async (req, res) => {
    if (req.params.id === me(req).id) throw new HttpError(400, 'You cannot remove yourself. Hand the shop to another owner first.');
    const members = await store.members(me(req).teamId);
    const target = members.find((m) => m.id === req.params.id);
    if (!target) throw new HttpError(404, 'No such member.');
    if (target.role === 'owner' && members.filter((m) => m.role === 'owner').length < 2) throw new HttpError(400, 'A team needs an owner.');
    await store.removeMember(me(req).teamId, String(req.params.id));
    res.status(204).end();
  });

  app.post('/v1/invites', auth('owner'), async (req, res) => {
    const role: Role = req.body?.role === 'owner' ? 'owner' : 'staff';
    const code = inviteCode((n) => randomBytes(n));
    const expiresAt = new Date(now().getTime() + INVITE_DAYS * 86_400_000);
    await store.createInvite({ code, teamId: me(req).teamId, role, createdBy: me(req).id, expiresAt });
    res.status(201).json({ code, role, expiresAt: expiresAt.toISOString() });
  });

  app.get('/v1/invites', auth('owner'), async (req, res) => {
    res.json({ invites: await store.openInvites(me(req).teamId, now()) });
  });

  app.delete('/v1/invites/:code', auth('owner'), async (req, res) => {
    const ok = await store.revokeInvite(me(req).teamId, normaliseCode(req.params.code));
    res.status(ok ? 204 : 404).end();
  });

  /** One more use of a skill today. A count only: what was said never leaves the phone. */
  app.post('/v1/usage', auth(), async (req, res) => {
    const skill = typeof req.body?.skill === 'string' ? req.body.skill.slice(0, 60) : '';
    if (!/^[a-z0-9][a-z0-9-]*$/.test(skill)) throw new HttpError(400, 'Send the skill id.');
    const count = await store.addUsage({ teamId: me(req).teamId, memberId: me(req).id, skill, day: day(now()), count: 1 });
    res.json({ skill, day: day(now()), count });
  });

  app.get('/v1/usage', auth('owner'), async (req, res) => {
    const days = Math.min(90, Math.max(1, Number(req.query.days) || 14));
    const since = day(new Date(now().getTime() - (days - 1) * 86_400_000));
    res.json({ since, rows: await store.usage(me(req).teamId, since) });
  });

  /** The official skills and connectors, so the admin panel can show them without bundling the engine. */
  app.get('/v1/catalogue', (_req, res) => {
    res.json({
      skills: libraryMetas().map(({ id, name, description, track, author, connectors }) => ({ id, name, description, track, author, connectors })),
      connectors: CONNECTORS.map(({ id, name, description, by, kind, setup, defaultOn }) => ({ id, name, description, by, kind, setup: setup ?? null, defaultOn: !!defaultOn })),
    });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });
  // Express 5 sends a rejected handler here.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    if (err && typeof err === 'object' && (err as { type?: string }).type === 'entity.too.large') return void res.status(413).json({ error: 'That is too big.' });
    if (err instanceof SyntaxError) return void res.status(400).json({ error: 'Send JSON.' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side. Your books on the phone are not affected.' });
  });
  return app;
}
