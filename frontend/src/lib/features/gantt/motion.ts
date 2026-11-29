import type { TransitionConfig } from 'svelte/transition';

function sampleCubicBezier(t: number, p1: number, p2: number): number {
	const inv = 1 - t;
	return 3 * inv * inv * t * p1 + 3 * inv * t * t * p2 + t * t * t;
}

function sampleCubicBezierDerivative(t: number, p1: number, p2: number): number {
	const inv = 1 - t;
	return 3 * inv * inv * p1 + 6 * inv * t * (p2 - p1) + 3 * t * t * (1 - p2);
}

/**
 * Creates a cubic-bezier easing function matching CSS `cubic-bezier(x1, y1, x2, y2)`.
 */
function createCubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
	return (x: number): number => {
		if (x <= 0) return 0;
		if (x >= 1) return 1;

		let t = x;
		for (let i = 0; i < 6; i += 1) {
			const error = sampleCubicBezier(t, x1, x2) - x;
			if (Math.abs(error) < 1e-6) {
				break;
			}
			const derivative = sampleCubicBezierDerivative(t, x1, x2);
			if (Math.abs(derivative) < 1e-6) {
				break;
			}
			t -= error / derivative;
		}

		// Fall back to bisection if Newton-Raphson drifted outside [0, 1].
		if (t < 0 || t > 1) {
			let lo = 0;
			let hi = 1;
			t = x;
			for (let i = 0; i < 12; i += 1) {
				const mid = (lo + hi) / 2;
				const val = sampleCubicBezier(mid, x1, x2);
				if (val < x) {
					lo = mid;
				} else {
					hi = mid;
				}
				t = mid;
			}
		}

		return sampleCubicBezier(t, y1, y2);
	};
}

/** Matches `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`. */
export const easeOut = createCubicBezier(0.23, 1, 0.32, 1);

/** Matches `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`. */
export const easeDrawer = createCubicBezier(0.32, 0.72, 0, 1);

export function prefersReducedMotion(): boolean {
	return (
		typeof window !== 'undefined' &&
		typeof window.matchMedia === 'function' &&
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

/** Exit transition for the right-hand task inspector drawer. */
export function drawerOut(node: Element): TransitionConfig {
	void node;
	if (prefersReducedMotion()) {
		return {
			duration: 120,
			easing: easeOut,
			css: (t) => `opacity: ${t};`
		};
	}
	return {
		duration: 220,
		easing: easeDrawer,
		css: (t, u) => `transform: translateX(${u * 100}%); opacity: ${t};`
	};
}

/** Exit transition for the bottom-centered undo toast. */
export function toastOut(node: Element): TransitionConfig {
	void node;
	if (prefersReducedMotion()) {
		return {
			duration: 120,
			easing: easeOut,
			css: (t) => `transform: translate(-50%, 0); opacity: ${t};`
		};
	}
	return {
		duration: 180,
		easing: easeOut,
		css: (t, u) => `transform: translate(-50%, ${u * 100}%) scale(${1 - u * 0.02}); opacity: ${t};`
	};
}

/** Exit transition for trigger-anchored popovers and dropdown menus. */
export function popoverOut(node: Element): TransitionConfig {
	void node;
	if (prefersReducedMotion()) {
		return {
			duration: 100,
			easing: easeOut,
			css: (t) => `opacity: ${t};`
		};
	}
	return {
		duration: 120,
		easing: easeOut,
		css: (t, u) => `transform: scale(${1 - u * 0.04}) translateY(${-4 * u}px); opacity: ${t};`
	};
}

/** Exit transition for modal backdrops. */
export function backdropOut(node: Element): TransitionConfig {
	void node;
	return {
		duration: prefersReducedMotion() ? 120 : 150,
		easing: easeOut,
		css: (t) => `opacity: ${t};`
	};
}

/** Exit transition for centered modal dialogs. */
export function modalOut(node: Element): TransitionConfig {
	void node;
	if (prefersReducedMotion()) {
		return {
			duration: 120,
			easing: easeOut,
			css: (t) => `opacity: ${t};`
		};
	}
	return {
		duration: 150,
		easing: easeOut,
		css: (t, u) => `transform: scale(${1 - u * 0.04}); opacity: ${t};`
	};
}
