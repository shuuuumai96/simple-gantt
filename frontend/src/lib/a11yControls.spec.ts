import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

function readText(url: URL): string {
	return readFileSync(url, 'utf8');
}

describe('a11y controls regression checks', () => {
	it('associates import file input with a label in GanttToolbar', () => {
		const source = readText(new URL('./components/gantt/GanttToolbar.svelte', import.meta.url));

		expect(source).toMatch(/<label\s+for="gantt-import-file"\s+class="sr-only">/);
		expect(source).toMatch(/<input[\s\S]*id="gantt-import-file"[\s\S]*class="sr-only"/);
	});

	it('keeps tap targets large enough in TaskListPane header resize controls', () => {
		const source = readText(new URL('./components/gantt/TaskListPane.svelte', import.meta.url));

		expect(source).toMatch(/h-12 w-12[^"\n]*cursor-col-resize/);
		expect(source).not.toMatch(/cursor-col-resize[^"\n]*w-11/);
	});

	it('places column auto-fit action inside the toolbar overflow menu', () => {
		const toolbarSource = readText(
			new URL('./components/gantt/GanttToolbar.svelte', import.meta.url)
		);

		expect(toolbarSource).toMatch(/onAutoFit/);
		expect(toolbarSource).toMatch(/列幅を自動調整/);
	});
});
