const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(`${__dirname}/sunlife-claims.user.js`, 'utf8');
const b64 = (s) => Buffer.from(s).toString('base64');

// rows: [sequence, yyyymmdd]; failures: how many site downloads fail first.
function page({ rows, failures = 0, storage = {} }) {
    const downloads = [];
    let clicks = 0;
    class HTMLAnchorElement {
        click() {
            downloads.push({ name: this.download, href: this.href });
        }
    }
    const button = () => ({
        click() {
            clicks++;
            if (failures > 0) {
                failures--;
                return; // site shows its error, no blob
            }
            const a = new HTMLAnchorElement();
            a.href = 'blob:pdf';
            a.download = 'Claim Statement.pdf';
            a.click();
        },
    });
    const links = rows.map(([seq, date]) => {
        const btn = button();
        return {
            href: `/gb-claims-dashboard/claimstatement?sequence=${b64(seq)}&date=${b64(date)}`,
            closest: () => ({ querySelector: () => btn }),
        };
    });
    let status;
    const context = {
        location: { hostname: 'www.sunnet.sunlife.com', href: 'https://www.sunnet.sunlife.com/client-coverage/' },
        HTMLAnchorElement,
        URL: Object.assign(class extends URL {}, { createObjectURL: () => 'blob:saved', revokeObjectURL() {} }),
        Blob,
        atob,
        JSON,
        console,
        setTimeout: (fn, ms) => setTimeout(fn, ms >= 1000 ? 1 : ms),
        clearTimeout,
        fetch: async () => ({ arrayBuffer: async () => new TextEncoder().encode('%PDF-1.4').buffer }),
        localStorage: {
            getItem: (k) => storage[k] ?? null,
            setItem: (k, v) => { storage[k] = v; },
        },
        document: {
            querySelectorAll: () => links,
            createElement: (tag) => (tag === 'a' ? new HTMLAnchorElement() : { style: {}, addEventListener(_, fn) { this.onclick = fn; } }),
            body: { append(el) { status = el; } },
        },
    };
    context.window = context;
    context.window.top = context;
    vm.runInNewContext(source, context);
    const run = async () => {
        status.textContent = '';
        status.onclick();
        for (let i = 0; i < 200 && !/^(Saved|Failed|No claims)/.test(status.textContent); i++) {
            await new Promise((r) => setTimeout(r, 5));
        }
        return status.textContent;
    };
    return { run, downloads, storage, clicks: () => clicks };
}

test('metadata targets only the Sun Life coverage page', () => {
    const includes = [...source.matchAll(/^\/\/ @include\s+(\S+)/gm)].map(([, p]) => p);
    assert.deepEqual(includes, ['https://www.sunnet.sunlife.com/client-coverage/*']);
    assert.match(source, /@downloadURL\s+https:\/\/github\.com\/XBadFellaX\/NeonQuark\/releases\/latest\/download\/sunlife-claims\.user\.js/);
});

test('saves one file per statement and skips them on the next run', async () => {
    const p = page({ rows: [['027711', '20261112'], ['026090', '20261101'], ['026090', '20261101']] });
    assert.equal(await p.run(), 'Saved 2 new, 0 already in Downloads');
    assert.deepEqual(p.downloads.map((d) => d.name), [
        'SunLife claim 2026-11-12 027711.pdf',
        'SunLife claim 2026-11-01 026090.pdf',
    ]);
    assert.equal(await p.run(), 'Saved 0 new, 2 already in Downloads');
    assert.equal(p.downloads.length, 2);
});

test('remembers saved statements across page loads', async () => {
    const storage = {};
    await page({ rows: [['027711', '20261112']], storage }).run();
    const next = page({ rows: [['027711', '20261112'], ['028000', '20261120']], storage });
    assert.equal(await next.run(), 'Saved 1 new, 1 already in Downloads');
    assert.deepEqual(next.downloads.map((d) => d.name), ['SunLife claim 2026-11-20 028000.pdf']);
});

test('retries when the site download fails', async () => {
    const p = page({ rows: [['027711', '20261112']], failures: 2 });
    assert.equal(await p.run(), 'Saved 1 new, 0 already in Downloads');
    assert.equal(p.clicks(), 3);
    assert.equal(p.downloads.length, 1);
});

test('ignores links without a valid sequence and date', async () => {
    const p = page({ rows: [['abc', '20261112'], ['027711', '2026']] });
    assert.equal(await p.run(), 'No claims in the table yet');
});
