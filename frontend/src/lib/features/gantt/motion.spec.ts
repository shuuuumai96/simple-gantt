import { afterEach, describe, expect, it, vi } from 'vitest';
import { backdropOut, drawerOut, modalOut, popoverOut, toastOut } from './motion';

function mockReducedMotion(matches: boolean): void {
	vi.stubGlobal('window', {
		matchMedia: vi.fn().mockReturnValue({ matches })
	});
}

describe('motion exit transitions', () => {
	const dummyNode = {} as Element;

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('drawerOut slides out to the right in normal mode and fades gently in reduced motion', () => {
		mockReducedMotion(false);
		const normal = drawerOut(dummyNode);
		expect(normal.duration).toBe(220);
		expect(normal.css?.(1, 0)).toBe('transform: translateX(0%); opacity: 1;');
		expect(normal.css?.(0, 1)).toBe('transform: translateX(100%); opacity: 0;');

		mockReducedMotion(true);
		const reduced = drawerOut(dummyNode);
		expect(reduced.duration).toBe(120);
		expect(reduced.css?.(1, 0)).toBe('opacity: 1;');
		expect(reduced.css?.(0, 1)).toBe('opacity: 0;');
	});

	it('toastOut slides down while staying horizontally centered in normal mode', () => {
		mockReducedMotion(false);
		const normal = toastOut(dummyNode);
		expect(normal.duration).toBe(180);
		expect(normal.css?.(1, 0)).toBe('transform: translate(-50%, 0%) scale(1); opacity: 1;');
		expect(normal.css?.(0, 1)).toBe('transform: translate(-50%, 100%) scale(0.98); opacity: 0;');

		mockReducedMotion(true);
		const reduced = toastOut(dummyNode);
		expect(reduced.duration).toBe(120);
		expect(reduced.css?.(1, 0)).toBe('transform: translate(-50%, 0); opacity: 1;');
		expect(reduced.css?.(0, 1)).toBe('transform: translate(-50%, 0); opacity: 0;');
	});

	it('popoverOut scales and translates subtly in normal mode and fades only in reduced motion', () => {
		mockReducedMotion(false);
		const normal = popoverOut(dummyNode);
		expect(normal.duration).toBe(120);
		expect(normal.css?.(1, 0)).toBe('transform: scale(1) translateY(0px); opacity: 1;');
		expect(normal.css?.(0, 1)).toBe('transform: scale(0.96) translateY(-4px); opacity: 0;');

		mockReducedMotion(true);
		const reduced = popoverOut(dummyNode);
		expect(reduced.duration).toBe(100);
		expect(reduced.css?.(1, 0)).toBe('opacity: 1;');
		expect(reduced.css?.(0, 1)).toBe('opacity: 0;');
	});

	it('backdropOut fades opacity in both modes', () => {
		mockReducedMotion(false);
		const normal = backdropOut(dummyNode);
		expect(normal.duration).toBe(150);
		expect(normal.css?.(1, 0)).toBe('opacity: 1;');
		expect(normal.css?.(0, 1)).toBe('opacity: 0;');

		mockReducedMotion(true);
		const reduced = backdropOut(dummyNode);
		expect(reduced.duration).toBe(120);
		expect(reduced.css?.(0, 1)).toBe('opacity: 0;');
	});

	it('modalOut scales down subtly in normal mode and fades only in reduced motion', () => {
		mockReducedMotion(false);
		const normal = modalOut(dummyNode);
		expect(normal.duration).toBe(150);
		expect(normal.css?.(1, 0)).toBe('transform: scale(1); opacity: 1;');
		expect(normal.css?.(0, 1)).toBe('transform: scale(0.96); opacity: 0;');

		mockReducedMotion(true);
		const reduced = modalOut(dummyNode);
		expect(reduced.duration).toBe(120);
		expect(reduced.css?.(1, 0)).toBe('opacity: 1;');
		expect(reduced.css?.(0, 1)).toBe('opacity: 0;');
	});
});
