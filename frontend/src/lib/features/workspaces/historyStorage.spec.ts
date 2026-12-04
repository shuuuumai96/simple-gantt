import { describe, expect, it } from 'vitest';
import {
	getLastVisitedWorkspaceId,
	loadWorkspaceHistory,
	recordWorkspaceVisit,
	removeWorkspaceFromHistory
} from './historyStorage';

function createMemoryStorage(): Storage {
	const store = new Map<string, string>();
	return {
		get length() {
			return store.size;
		},
		clear() {
			store.clear();
		},
		getItem(key: string) {
			return store.get(key) ?? null;
		},
		key(index: number) {
			return [...store.keys()][index] ?? null;
		},
		removeItem(key: string) {
			store.delete(key);
		},
		setItem(key: string, value: string) {
			store.set(key, value);
		}
	};
}

describe('workspace historyStorage', () => {
	it('records visits, updates existing entries, and tracks last visited id', () => {
		const storage = createMemoryStorage();

		expect(loadWorkspaceHistory(storage)).toEqual([]);
		expect(getLastVisitedWorkspaceId(storage)).toBeNull();

		recordWorkspaceVisit({ id: 'ws-a', name: '開発チーム', hasPassword: false }, storage);
		recordWorkspaceVisit({ id: 'ws-b', name: '営業チーム', hasPassword: true }, storage);

		const history = loadWorkspaceHistory(storage);
		expect(history.map((item) => item.id)).toEqual(['ws-b', 'ws-a']);
		expect(getLastVisitedWorkspaceId(storage)).toBe('ws-b');

		recordWorkspaceVisit({ id: 'ws-a', name: '開発チーム（改）', hasPassword: true }, storage);
		const updated = loadWorkspaceHistory(storage);
		expect(updated).toHaveLength(2);
		expect(updated[0]).toMatchObject({
			id: 'ws-a',
			name: '開発チーム（改）',
			hasPassword: true
		});

		const afterRemove = removeWorkspaceFromHistory('ws-a', storage);
		expect(afterRemove.map((item) => item.id)).toEqual(['ws-b']);
	});
});
