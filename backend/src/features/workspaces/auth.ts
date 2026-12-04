import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { HTTP_STATUS } from '@simple-gantt/shared/http-status';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { findWorkspaceAuthById } from './repository';

const WORKSPACE_ROOT = path.resolve(import.meta.dirname, '../../../..');
export const WORKSPACE_SESSION_COOKIE_NAME = 'sg_ws_token';
const WORKSPACE_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

let cachedSecret: string | null = null;

function resolveSecretFilePath(): string | null {
	const rawDbUrl = process.env.DATABASE_URL?.trim();
	if (!rawDbUrl) {
		return path.resolve(WORKSPACE_ROOT, 'prisma/.session-secret');
	}
	if (!rawDbUrl.startsWith('file:')) {
		return path.resolve(WORKSPACE_ROOT, 'prisma/.session-secret');
	}
	const filePath = rawDbUrl.slice('file:'.length);
	if (filePath === ':memory:') {
		return null;
	}
	const absoluteDbPath = path.isAbsolute(filePath)
		? filePath
		: path.resolve(WORKSPACE_ROOT, filePath);
	return path.join(path.dirname(absoluteDbPath), '.session-secret');
}

export function getSessionSecret(): string {
	const envSecret = process.env.SESSION_SECRET?.trim();
	if (envSecret) {
		return envSecret;
	}
	if (cachedSecret) {
		return cachedSecret;
	}

	const secretFilePath = resolveSecretFilePath();
	if (secretFilePath) {
		try {
			const existing = fs.readFileSync(secretFilePath, 'utf8').trim();
			if (existing.length >= 32) {
				cachedSecret = existing;
				return cachedSecret;
			}
		} catch {
			// 初回起動時はファイルが存在しないため新規生成する
		}

		const generated = crypto.randomBytes(32).toString('hex');
		try {
			fs.mkdirSync(path.dirname(secretFilePath), { recursive: true });
			fs.writeFileSync(secretFilePath, generated, { mode: 0o600 });
		} catch {
			// 書き込み不可環境でもプロセス内の秘密鍵でフォールバックする
		}
		cachedSecret = generated;
		return cachedSecret;
	}

	cachedSecret = crypto.randomBytes(32).toString('hex');
	return cachedSecret;
}

export function resetCachedSessionSecretForTest(): void {
	cachedSecret = null;
}

const SCRYPT_KEY_LENGTH = 64;

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
	return new Promise((resolve, reject) => {
		crypto.scrypt(password, salt, SCRYPT_KEY_LENGTH, (error, derivedKey) => {
			if (error) {
				reject(error);
				return;
			}
			resolve(derivedKey);
		});
	});
}

export async function hashWorkspacePassword(password: string): Promise<string> {
	const salt = crypto.randomBytes(16);
	const derivedKey = await scryptAsync(password, salt);
	return `scrypt$${salt.toString('base64url')}$${derivedKey.toString('base64url')}`;
}

export async function verifyWorkspacePassword(password: string, hash: string): Promise<boolean> {
	const parts = hash.split('$');
	if (parts.length !== 3 || parts[0] !== 'scrypt') {
		return false;
	}
	try {
		const salt = Buffer.from(parts[1], 'base64url');
		const expectedKey = Buffer.from(parts[2], 'base64url');
		if (salt.length === 0 || expectedKey.length !== SCRYPT_KEY_LENGTH) {
			return false;
		}
		const derivedKey = await scryptAsync(password, salt);
		return crypto.timingSafeEqual(derivedKey, expectedKey);
	} catch {
		return false;
	}
}

function signPayload(payload: string): string {
	return crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
}

export function createWorkspaceSessionToken(workspaceId: string, authVersion: number): string {
	const issuedAt = Math.floor(Date.now() / 1000);
	const payload = `${workspaceId}.${authVersion}.${issuedAt}`;
	const signature = signPayload(payload);
	return `${payload}.${signature}`;
}

export function verifyWorkspaceSessionToken(
	token: string | undefined,
	expectedWorkspaceId: string,
	expectedAuthVersion: number
): boolean {
	if (!token) {
		return false;
	}

	const parts = token.split('.');
	if (parts.length !== 4) {
		return false;
	}

	const [workspaceId, authVersionRaw, issuedAtRaw, signature] = parts;
	if (!workspaceId || !authVersionRaw || !issuedAtRaw || !signature) {
		return false;
	}

	const authVersion = Number.parseInt(authVersionRaw, 10);
	if (workspaceId !== expectedWorkspaceId || authVersion !== expectedAuthVersion) {
		return false;
	}

	const payload = `${workspaceId}.${authVersionRaw}.${issuedAtRaw}`;
	const expectedSignature = signPayload(payload);
	const actualBuffer = Buffer.from(signature, 'utf8');
	const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
	if (actualBuffer.length !== expectedBuffer.length) {
		return false;
	}
	return crypto.timingSafeEqual(actualBuffer, expectedBuffer);
}

function isSecureRequest(c: Context): boolean {
	const forwardedProto = c.req.header('x-forwarded-proto');
	if (forwardedProto) {
		return forwardedProto.split(',')[0]?.trim().toLowerCase() === 'https';
	}
	return c.req.url.startsWith('https://');
}

export function workspaceCookiePath(workspaceId: string): string {
	return `/api/workspaces/${encodeURIComponent(workspaceId)}`;
}

export function setWorkspaceSessionCookie(
	c: Context,
	workspaceId: string,
	authVersion: number
): void {
	const token = createWorkspaceSessionToken(workspaceId, authVersion);
	setCookie(c, WORKSPACE_SESSION_COOKIE_NAME, token, {
		httpOnly: true,
		sameSite: 'Lax',
		secure: isSecureRequest(c),
		path: workspaceCookiePath(workspaceId),
		maxAge: WORKSPACE_SESSION_MAX_AGE_SECONDS
	});
}

export function clearWorkspaceSessionCookie(c: Context, workspaceId: string): void {
	deleteCookie(c, WORKSPACE_SESSION_COOKIE_NAME, {
		path: workspaceCookiePath(workspaceId)
	});
}

export function isWorkspaceRequestUnlocked(
	c: Context,
	workspace: { id: string; passwordHash: string | null; authVersion: number }
): boolean {
	if (workspace.passwordHash === null) {
		return true;
	}
	const token = getCookie(c, WORKSPACE_SESSION_COOKIE_NAME);
	return verifyWorkspaceSessionToken(token, workspace.id, workspace.authVersion);
}

export const requireWorkspaceAccess: MiddlewareHandler = async (c, next) => {
	const workspaceId = c.req.param('workspaceId')?.trim();
	if (!workspaceId) {
		throw new HTTPException(HTTP_STATUS.BAD_REQUEST, {
			message: 'workspaceId は必須です。'
		});
	}

	const workspace = await findWorkspaceAuthById(workspaceId);
	if (!workspace) {
		throw new HTTPException(HTTP_STATUS.NOT_FOUND, {
			message: 'workspace not found'
		});
	}

	if (!isWorkspaceRequestUnlocked(c, workspace)) {
		throw new HTTPException(HTTP_STATUS.UNAUTHORIZED, {
			message: 'ワークスペースのパスワード認証が必要です。'
		});
	}

	await next();
};
