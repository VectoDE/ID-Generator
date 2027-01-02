// SPDX-FileCopyrightText: 2024 Vecto <https://github.com/VectoDE>
//
// SPDX-License-Identifier: BSD-3-Clause

// Serves the built playground (playground/dist) and drives it in headless Chrome over the DevTools protocol:
// pattern generation, every preset, the standard formats and the read-an-ID section must actually work, the
// social meta tags must point at the canonical address, and axe must find no serious or critical WCAG
// violations. No paid services and no browser-automation dependency: Node's built-in WebSocket speaks CDP and
// axe-core is injected into the page. Run `npm run build:playground` first, then `npm run smoke:playground`.
// Chrome is found via CHROME_BIN or the usual binary names; CI runners ship google-chrome.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../playground/dist/', import.meta.url));
const canonical = 'https://vectode-id-generator.pages.dev/';
const failures = [];
const check = (label, condition, detail = '') => {
  if (condition) {
    console.log(`ok  ${label}`);
  } else {
    failures.push(label);
    console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
};

// The GitHub Pages redirect page must keep forwarding to the canonical playground address.
const moved = await readFile(new URL('../playground/moved.html', import.meta.url), 'utf8');
check('redirect page forwards to the canonical address', moved.includes(`url=${canonical}`));
check('redirect page names the canonical address', moved.includes(`<link rel="canonical" href="${canonical}" />`));

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname)).replace(/^[/\\]+/, '');
  const file = join(root, path === '' ? 'index.html' : path);
  if (!file.startsWith(root)) {
    response.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const pageUrl = `http://127.0.0.1:${server.address().port}/`;

const chromeBin = process.env.CHROME_BIN ?? 'google-chrome';
const chrome = spawn(
  chromeBin,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    '--remote-debugging-address=127.0.0.1',
    'about:blank',
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] }
);
const browserWsUrl = await new Promise((resolve, reject) => {
  let buffer = '';
  const timer = setTimeout(() => reject(new Error('Chrome did not report a DevTools endpoint within 30s')), 30_000);
  chrome.stderr.on('data', (chunk) => {
    buffer += chunk;
    const match = /DevTools listening on (ws:\/\/\S+)/.exec(buffer);
    if (match) {
      clearTimeout(timer);
      resolve(match[1]);
    }
  });
  chrome.on('error', (error) => {
    clearTimeout(timer);
    reject(new Error(`Could not start Chrome (${chromeBin}): ${error.message}. Set CHROME_BIN.`));
  });
  chrome.on('exit', (code) => {
    clearTimeout(timer);
    reject(new Error(`Chrome exited early with code ${code}: ${buffer.trim()}`));
  });
});

const socket = new WebSocket(browserWsUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
let nextId = 0;
const pending = new Map();
const pageErrors = [];
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id !== undefined && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) {
      reject(new Error(`${message.error.message} (${message.error.code})`));
    } else {
      resolve(message.result);
    }
  } else if (message.method === 'Runtime.exceptionThrown') {
    pageErrors.push(message.params.exceptionDetails?.exception?.description ?? 'uncaught exception');
  } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
    pageErrors.push(message.params.entry.text);
  }
});
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

try {
  const { targetId } = await send('Target.createTarget', { url: pageUrl });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Runtime.enable', {}, sessionId);
  await send('Log.enable', {}, sessionId);
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      sessionId
    );
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    }
    return result.value;
  };

  // Wait until the module script has rendered the first preview and the format table.
  const ready = await evaluate(`new Promise((resolve) => {
    const deadline = Date.now() + 15000;
    const tick = () => {
      const id = document.getElementById('id-text')?.textContent ?? '';
      const rows = document.querySelectorAll('#formats tr').length;
      if ((id !== '' && rows === 5) || Date.now() > deadline) resolve({ id, rows });
      else setTimeout(tick, 100);
    };
    tick();
  })`);
  check('page renders a preview and five standard formats', ready.id !== '' && ready.rows === 5, JSON.stringify(ready));

  const result = await evaluate(`(async () => {
    const out = {};
    const waitFor = async (label, condition) => {
      const deadline = Date.now() + 10000;
      while (!condition()) {
        if (Date.now() > deadline) throw new Error('timed out waiting for ' + label + '; preview=' + preview() + '; history=' + byId('history')?.textContent + '; error=' + byId('error')?.textContent);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    };
    const byId = (id) => document.getElementById(id);
    const preview = () => byId('id-text').textContent;
    const setValue = (input, value) => {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const selectPreset = async (name, patternPart) => {
      const select = byId('preset');
      select.value = name;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      await waitFor(name + ' preset', () => byId('pattern').value.includes(patternPart));
    };

    out.canonical = document.querySelector('link[rel="canonical"]')?.href;
    out.ogUrl = document.querySelector('meta[property="og:url"]')?.content;
    out.twitterCard = document.querySelector('meta[name="twitter:card"]')?.content;

    // Invoice preset: preview, generate, and the counter moving on without burning a number on preview.
    await selectPreset('invoice', 'INV-');
    await waitFor('invoice preview', () => /^INV-\\d{4}-00001$/.test(preview()));
    out.invoicePreview = preview();
    await waitFor('invoice generate enabled', () => !byId('generate').disabled);
    byId('generate').click();
    await waitFor('invoice history', () => byId('history').firstElementChild?.textContent === out.invoicePreview);
    await waitFor('invoice next preview', () => /^INV-\\d{4}-00002$/.test(preview()));
    out.invoiceNext = preview();

    // Club preset with its value fields.
    await selectPreset('club', '{club}');
    setValue(byId('value-club'), 'hknet');
    setValue(byId('value-role'), '1-2');
    setValue(byId('value-area'), '1234');
    await waitFor('club preview', () => /^HKNET#1-2\\/1234-\\d{4}$/.test(preview()));
    out.clubPreview = preview();

    // Order preset needs no values.
    await selectPreset('order', 'ORD-');
    await waitFor('order preview', () => /^ORD-\\d{8}-[A-Z0-9]{6}$/.test(preview()));
    out.orderPreview = preview();

    // A custom pattern with a value token.
    await selectPreset('custom', '');
    setValue(byId('pattern'), '{team}-{seq:4}');
    await waitFor('team field', () => byId('value-team') !== null);
    setValue(byId('value-team'), 'ops');
    await waitFor('custom preview', () => preview() === 'ops-0001');
    out.customPreview = preview();
    byId('generate').click();
    await waitFor('custom history', () => byId('history').firstElementChild?.textContent === 'ops-0001');

    // Standard formats: shape of every example, and New really makes a new one.
    const rows = [...document.querySelectorAll('#formats tr')];
    out.formats = rows.map((row) => ({
      name: row.querySelector('th').textContent,
      example: row.querySelector('.example').textContent,
    }));
    const uuidRow = rows[0];
    const before = uuidRow.querySelector('.example').textContent;
    uuidRow.querySelector('button[aria-label^="New"]').click();
    out.uuidRenewed = uuidRow.querySelector('.example').textContent !== before;

    // Read an ID: a UUID v7 from the table, then an ID that fits the pattern above.
    const uuid7 = out.formats.find((format) => format.name === 'UUID v7').example;
    setValue(byId('read-input'), uuid7);
    await waitFor('uuid read-out', () => byId('read-result').textContent.includes('UUID version 7'));
    out.readUuid = byId('read-result').textContent;
    setValue(byId('read-input'), 'ops-0001');
    await waitFor('pattern read-out', () => byId('read-result').textContent.includes('{seq}'));
    out.readPattern = byId('read-result').textContent;
    return out;
  })()`);

  check('canonical URL points at the live playground', result.canonical === canonical, result.canonical);
  check('Open Graph URL matches the canonical URL', result.ogUrl === canonical, result.ogUrl);
  check('Twitter card is present', result.twitterCard === 'summary_large_image', result.twitterCard);
  check(
    'invoice preset previews and generates',
    /^INV-\d{4}-00001$/.test(result.invoicePreview),
    result.invoicePreview
  );
  check('sequence moves on after generating', /^INV-\d{4}-00002$/.test(result.invoiceNext), result.invoiceNext);
  check('club preset fills its value fields', /^HKNET#1-2\/1234-\d{4}$/.test(result.clubPreview), result.clubPreview);
  check('order preset previews', /^ORD-\d{8}-[A-Z0-9]{6}$/.test(result.orderPreview), result.orderPreview);
  check('custom pattern with a value token generates', result.customPreview === 'ops-0001', result.customPreview);
  const shapes = {
    'UUID v4': /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    'UUID v7': /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    ULID: /^[0-9A-HJKMNP-TV-Z]{26}$/,
    NanoID: /^[\w-]{21}$/,
    Snowflake: /^\d+$/,
  };
  for (const format of result.formats) {
    check(`standard format ${format.name}`, shapes[format.name]?.test(format.example) ?? false, format.example);
  }
  check('New button renews a standard format', result.uuidRenewed === true);
  check('read-an-ID recognises a UUID v7', result.readUuid.includes('UUID version 7'), result.readUuid);
  check('read-an-ID splits a pattern ID', result.readPattern.includes('ops'), result.readPattern);

  // Accessibility: axe-core over the live DOM, WCAG 2.x A/AA tags, serious and critical violations fail.
  const axeSource = await readFile(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
  await evaluate(axeSource);
  const violations = await evaluate(
    `axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } })
       .then((results) => results.violations.map((violation) => ({
         id: violation.id,
         impact: violation.impact,
         help: violation.help,
         nodes: violation.nodes.map((node) => node.target.join(' ')),
       })))`
  );
  for (const violation of violations) {
    console.log(`axe  ${violation.impact}: ${violation.id} — ${violation.help} (${violation.nodes.join('; ')})`);
  }
  const serious = violations.filter((violation) => violation.impact === 'serious' || violation.impact === 'critical');
  check('no serious or critical axe violations', serious.length === 0, serious.map((v) => v.id).join(', '));
} finally {
  socket.close();
  chrome.kill();
  server.close();
}

check('no page errors', pageErrors.length === 0, pageErrors.join('; '));
if (failures.length > 0) {
  console.error(`Playground smoke test failed: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('Playground smoke and accessibility check passed.');
