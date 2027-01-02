// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { presets } from '../src/pattern/presets.js';

const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('playground/index.html');
const css = read('playground/styles.css');
const canonical = 'https://vectode-id-generator.pages.dev/';

describe('playground metadata', () => {
  it('points canonical, Open Graph and Twitter cards at the live address', () => {
    expect(html).toContain(`<link rel="canonical" href="${canonical}" />`);
    expect(html).toContain(`<meta property="og:url" content="${canonical}" />`);
    expect(html).toContain(`<meta property="og:image" content="${canonical}og.svg" />`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain(`<meta name="twitter:image" content="${canonical}og.svg" />`);
    expect(html).toContain('<meta name="robots" content="index, follow" />');
    expect(html).toMatch(/<title>[^<]{20,}<\/title>/);
    expect(html).toContain('name="description"');
    expect(html).toContain('name="theme-color"');
  });

  it('carries structured data that only states verifiable facts', () => {
    const match = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
    expect(match).not.toBeNull();
    const data = JSON.parse(match?.[1] ?? '{}') as Record<string, unknown>;
    expect(data['@type']).toBe('SoftwareApplication');
    expect(data.url).toBe(canonical);
    expect(data.codeRepository).toBe('https://github.com/VectoDE/ID-Generator');
    expect(data.license).toContain('bsd-3-clause');
    expect(data).not.toHaveProperty('aggregateRating');
    expect(data).not.toHaveProperty('offers');
    expect(data).not.toHaveProperty('review');
  });

  it('ships robots and a sitemap for the same canonical address', () => {
    expect(read('playground/robots.txt')).toContain(`Sitemap: ${canonical}sitemap.xml`);
    expect(read('playground/sitemap.xml')).toContain(`<loc>${canonical}</loc>`);
    expect(read('playground/og.svg')).toContain('viewBox="0 0 1200 630"');
    const manifest = JSON.parse(read('playground/site.webmanifest')) as { start_url: string; icons: unknown[] };
    expect(manifest.start_url).toBe('/');
    expect(manifest.icons).toHaveLength(1);
  });

  it('copies every crawler and browser file into the build and caches it', () => {
    const build = read('scripts/build-playground.mjs');
    const headers = read('playground/_headers');
    for (const file of ['robots.txt', 'sitemap.xml', 'og.svg', 'icon.svg', 'site.webmanifest']) {
      expect(build).toContain(`'${file}'`);
      expect(headers).toContain(`/${file}`);
    }
    expect(headers).toContain("manifest-src 'self'");
    expect(headers).toContain('Cache-Control: no-cache');
  });
});

describe('playground presets', () => {
  it('offers every preset the library exports', () => {
    for (const name of Object.keys(presets)) {
      expect(html).toContain(`<option value="${name}">`);
    }
    expect(html).toContain('<option value="custom">Empty pattern</option>');
  });
});

describe('playground accessibility and motion', () => {
  it('keeps the skip link, live region and noscript note', () => {
    expect(html).toContain('<a class="skip" href="#main">Skip to content</a>');
    expect(html).toContain('<main id="main" tabindex="-1">');
    expect(html).toContain('<output id="status" class="visually-hidden"></output>');
    expect(html).toContain('<noscript>');
    expect(html).toContain('aria-live="polite"');
  });

  it('animates only transform and opacity, and not under reduced motion', () => {
    expect(css).toContain('body::before');
    expect(css).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(css).toContain('animation: drift 36s ease-in-out infinite alternate');
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('animation: none !important');
    expect(reduced).toContain('transition: none !important');
    expect(reduced).toContain('scroll-behavior: auto');
  });

  it('keeps a visible focus ring and forced-colours support', () => {
    expect(css).toContain(':focus-visible');
    expect(css).toContain('outline: 3px solid var(--focus)');
    expect(css).toContain('@media (forced-colors: active)');
    expect(css).toContain('@media (prefers-contrast: more)');
    expect(css).toContain('@media (width < 44rem)');
  });

  it('loads only its own script and stylesheet', () => {
    expect(html).toContain('<link rel="stylesheet" href="styles.css" />');
    expect(html).toContain('<script type="module" src="main.js"></script>');
    expect(html).not.toMatch(/<script[^>]+src="https?:/);
    expect(html).not.toMatch(/<link[^>]+rel="stylesheet"[^>]+href="https?:/);
  });
});

describe('playground smoke and accessibility check', () => {
  it('drives the built playground in headless Chrome and runs axe', () => {
    const smoke = read('scripts/smoke-playground.mjs');
    expect(smoke).toContain('playground/dist');
    expect(smoke).toContain('axe-core/axe.min.js');
    expect(smoke).toContain("violation.impact === 'serious'");
    expect(smoke).toContain('wcag22aa');
    for (const label of ['invoice preset', 'club preset', 'order preset', 'custom pattern', 'read-an-ID']) {
      expect(smoke).toContain(label);
    }
  });

  it('is wired into package scripts and the playground CI job', () => {
    const pkg = JSON.parse(read('package.json')) as {
      scripts: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(pkg.scripts['smoke:playground']).toBe('node scripts/smoke-playground.mjs');
    expect(pkg.devDependencies['axe-core']).toMatch(/^\d+\.\d+\.\d+$/);
    const ci = read('.github/workflows/ci.yml');
    const playgroundJob = ci.slice(ci.indexOf('  playground:'), ci.indexOf('  reuse:'));
    expect(playgroundJob).toContain('npm run build:playground');
    expect(playgroundJob).toContain('npm run smoke:playground');
  });

  it('keeps the GitHub Pages redirect pointing at the canonical address', () => {
    const moved = read('playground/moved.html');
    expect(moved).toContain(`content="0; url=${canonical}"`);
    expect(moved).toContain(`<link rel="canonical" href="${canonical}" />`);
  });
});
