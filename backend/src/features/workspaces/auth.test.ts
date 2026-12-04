import { describe, expect, it } from 'vitest';
import {
	createWorkspaceSessionToken,
	hashWorkspacePassword,
	verifyWorkspacePassword,
	verifyWorkspaceSessionToken
} from './auth';

describe('workspace auth helpers', () => {
	it('hashes and verifies passwords with scrypt', async () => {
		const hash = await hashWorkspacePassword('secret-pass-123');

		expect(hash).toMatch(/^scrypt\$/);
		expect(await verifyWorkspacePassword('secret-pass-123', hash)).toBe(true);
		expect(await verifyWorkspacePassword('wrong-pass', hash)).toBe(false);
		expect(await verifyWorkspacePassword('secret-pass-123', 'invalid-format')).toBe(false);
	});

	it('creates and verifies HMAC session tokens scoped by workspaceId and authVersion', () => {
		const token = createWorkspaceSessionToken('ws-alpha', 2);

		expect(verifyWorkspaceSessionToken(token, 'ws-alpha', 2)).toBe(true);
		expect(verifyWorkspaceSessionToken(token, 'ws-alpha', 3)).toBe(false);
		expect(verifyWorkspaceSessionToken(token, 'ws-beta', 2)).toBe(false);
		expect(verifyWorkspaceSessionToken(`${token}tampered`, 'ws-alpha', 2)).toBe(false);
		expect(verifyWorkspaceSessionToken(undefined, 'ws-alpha', 2)).toBe(false);
	});
});
