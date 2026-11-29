import { includeIgnoreFile } from '@eslint/compat';
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import path from 'node:path';
import ts from 'typescript-eslint';
import svelteConfig from './frontend/svelte.config.js';

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');
const frontendDir = path.resolve(import.meta.dirname, 'frontend');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	{
		ignores: ['prettier.config.cjs', '.agents/**', '.specify/**']
	},
	js.configs.recommended,
	...ts.configs.recommended,
	...svelte.configs.recommended,
	prettier,
	...svelte.configs.prettier,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } },
		rules: {
			// typescript-eslint recommends disabling no-undef for TypeScript projects.
			'no-undef': 'off'
		}
	},
	{
		files: ['frontend/**/*.svelte', 'frontend/**/*.svelte.ts', 'frontend/**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				tsconfigRootDir: frontendDir,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser,
				svelteConfig
			}
		}
	}
);
