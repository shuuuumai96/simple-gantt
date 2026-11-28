import { spawnSync } from 'node:child_process';
import { chmodSync } from 'node:fs';
import { join } from 'node:path';

const revParse = spawnSync('git', ['rev-parse', '--show-toplevel'], {
	encoding: 'utf8',
	stdio: ['ignore', 'pipe', 'ignore']
});

if (revParse.status === 0) {
	const repoRoot = revParse.stdout.trim();
	if (repoRoot) {
		spawnSync('git', ['config', 'core.hooksPath', '.githooks'], {
			cwd: repoRoot,
			stdio: 'ignore'
		});
		if (process.platform !== 'win32') {
			chmodSync(join(repoRoot, '.githooks', 'pre-commit'), 0o755);
		}
	}
}
