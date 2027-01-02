// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';

// TypeScript files are linted by Oxlint with type-aware rules (see .oxlintrc.json): typescript-eslint needs
// the TypeScript compiler API, which TypeScript 7 no longer ships, and its peer range stops below 6.1.
// ESLint keeps the JavaScript files, where the SonarJS rules apply.
export default defineConfig([
  { ignores: ['dist/', 'coverage/', 'playground/dist/', 'node_modules/', '**/*.ts'] },
  js.configs.recommended,
  // The rules SonarQube applies ("Sonar way"), so issues show up before the code reaches a scanner.
  sonarjs.configs.recommended,
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node } },
  },
  {
    // Command-line scripts print their results.
    files: ['bench/**', 'scripts/**'],
    rules: { 'no-console': 'off' },
  },
]);
