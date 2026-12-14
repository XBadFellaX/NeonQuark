const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(`${__dirname}/clearancehouse-bypass.user.js`, 'utf8');

function createStorage(initial = {}, { blocked = false } = {}) {
    const map = new Map(Object.entries(initial));
    return { map, blocked };
}

function run({
    href = 'https://theclearancehouse.com/ca/browse?collection=winter-outerwear&gender=Men',
    initialLocal = {},
    initialSession = {},
    blockedStorage = false,
} = {}) {
    const redirects = [];
    const localData = createStorage(initialLocal, { blocked: blockedStorage });
    const sessionData = createStorage(initialSession);

    class FakeStorage {
        constructor(backing) {
            this._backing = backing;
        }
        getItem(key) {
            if (this._backing.blocked) throw new Error('Blocked');
            return this._backing.map.has(key) ? this._backing.map.get(key) : null;
        }
        setItem(key, value) {
            if (this._backing.blocked) throw new Error('Blocked');
            this._backing.map.set(String(key), String(value));
        }
        removeItem(key) {
            if (this._backing.blocked) throw new Error('Blocked');
            this._backing.map.delete(String(key));
        }
    }

    const localStorage = new FakeStorage(localData);
    const sessionStorage = new FakeStorage(sessionData);
    const parsed = new URL(href);
    const windowObj = { localStorage, sessionStorage };

    vm.runInNewContext(source, {
        URL,
        Storage: FakeStorage,
        window: windowObj,
        localStorage,
        sessionStorage,
        location: {
            href,
            origin: parsed.origin,
            replace: url => redirects.push(url),
        },
        console: { warn() {} },
    });

    return { redirects, localStorage, sessionStorage, localData, sessionData };
}

test('clears existing tch_product_opens_v1 and blocks future reads/writes', () => {
    const { localStorage, sessionStorage, localData } = run({
        initialLocal: {
            tch_product_opens_v1: JSON.stringify({ day: '2026-12-13', productIds: ['1', '2', '3', '4', '5', '6', '7', '8'] }),
            tch_recent_products_v1: '["abc"]',
        },
    });

    assert.equal(localStorage.getItem('tch_product_opens_v1'), null);
    assert.equal(localData.map.has('tch_product_opens_v1'), false);

    localStorage.setItem('tch_product_opens_v1', JSON.stringify({ day: '2026-12-13', productIds: ['9'] }));
    assert.equal(localStorage.getItem('tch_product_opens_v1'), null);
    assert.equal(localData.map.has('tch_product_opens_v1'), false);

    assert.equal(localStorage.getItem('tch_recent_products_v1'), '["abc"]');
    localStorage.setItem('other_key', '123');
    assert.equal(localStorage.getItem('other_key'), '123');

    sessionStorage.setItem('tch_product_opens_v1', 'keep-session');
    assert.equal(sessionStorage.getItem('tch_product_opens_v1'), 'keep-session');
});

test('redirects /auth product_open_limit gate back to return_to', () => {
    const url = 'https://theclearancehouse.com/auth?mode=signup&source=product_open_limit&redirect=%2Fsubscribe%3Fsource%3Dproduct_open_limit%26return_to%3D%252Fca%252Fbrowse%253Fcollection%253Dwinter-outerwear%2526utm_source%253Dreddit%2526utm_medium%253Dpost%2526utm_campaign%253Dwinter_dec_2026%2526gender%253DMen';
    const { redirects } = run({ href: url });
    assert.deepEqual(redirects, [
        '/ca/browse?collection=winter-outerwear&utm_source=reddit&utm_medium=post&utm_campaign=winter_dec_2026&gender=Men',
    ]);
});

test('redirects /subscribe product_open_limit gate back to return_to', () => {
    const url = 'https://theclearancehouse.com/subscribe?source=product_open_limit&return_to=%2Fca%2Fbrowse%3Fcollection%3Dwinter-outerwear';
    const { redirects } = run({ href: url });
    assert.deepEqual(redirects, ['/ca/browse?collection=winter-outerwear']);
});

test('ignores normal auth/subscribe pages and unsafe external return_to targets', () => {
    for (const href of [
        'https://theclearancehouse.com/auth?mode=signup&redirect=%2Fca%2Fpenny',
        'https://theclearancehouse.com/subscribe?return_to=%2Fca%2Fbrowse',
        'https://theclearancehouse.com/subscribe?source=product_open_limit&return_to=//evil.example/phish',
        'https://theclearancehouse.com/auth?source=product_open_limit&redirect=https://evil.example/phish',
        'https://theclearancehouse.com/auth?source=product_open_limit&redirect=%2Fsubscribe%3Freturn_to%3D%2Fauth',
    ]) {
        assert.deepEqual(run({ href }).redirects, []);
    }
});

test('handles blocked localStorage gracefully without throwing', () => {
    const url = 'https://theclearancehouse.com/subscribe?source=product_open_limit&return_to=%2Fca%2Fbrowse';
    const { redirects } = run({ href: url, blockedStorage: true });
    assert.deepEqual(redirects, ['/ca/browse']);
});
