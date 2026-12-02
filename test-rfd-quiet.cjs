const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(`${__dirname}/rfd-quiet.user.js`, 'utf8');

function run({ href = 'https://forums.redflagdeals.com/hot-deals-f9/', theme = 'light', cookie = '', links = [] } = {}) {
    const root = { getAttribute(name) { return name === 'data-theme' ? theme : null; }, setAttribute(name, value) { if (name === 'data-theme') theme = value; } };
    const head = { appendChild(node) { nodes.push(node); } };
    const nodes = [];
    const document = {
        documentElement: root,
        head,
        cookie,
        querySelectorAll() { return links; },
        getElementById(id) { return nodes.find(node => node.id === id) ?? null; },
        createElement(tag) { return { id: '', textContent: '', tagName: tag.toUpperCase() }; },
    };
    let observerCallback;
    vm.runInNewContext(source, {
        URL,
        location: { href, origin: new URL(href).origin },
        document,
        MutationObserver: class {
            constructor(callback) { observerCallback = callback; }
            observe() {}
            disconnect() {}
        },
    });
    return { theme: () => theme, nodes, observerCallback, cookie: () => document.cookie };
}

test('metadata targets redflagdeals hosts', () => {
    const includes = [...source.matchAll(/^\/\/ @include\s+(\S+)/gm)].map(([, pattern]) =>
        new RegExp('^' + pattern.split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'));
    for (const href of [
        'https://redflagdeals.com/',
        'https://www.redflagdeals.com/',
        'https://forums.redflagdeals.com/hot-deals-f9/',
    ]) {
        assert.ok(includes.some(pattern => pattern.test(href)), href);
    }
});

function anchor(href) {
    return { href, nodeType: 1, matches(selector) { return selector === 'a[href]'; }, querySelectorAll() { return []; } };
}

test('opens the reported Merrell redirect directly and preserves destination query encoding', () => {
    for (const destination of [
        'https://www.merrell.com/CA/en_CA/home',
        'https://www.merrell.com/CA/en_CA/home?q=boots%20and%20shoes&discount=40%25#styles',
    ]) {
        const link = anchor(`http://go.redirectingat.com/?id=130832X1694315&xs=1&url=${encodeURIComponent(destination)}`);
        run({ links: [link] });
        assert.equal(link.href, destination);
    }
});

test('unwraps links added later, nested links, and changed hrefs', () => {
    const destination = 'https://www.merrell.com/CA/en_CA/home';
    const redirect = `https://go.redirectingat.com?url=${encodeURIComponent(destination)}`;
    const result = run();
    const added = anchor(redirect);
    const nested = anchor(redirect);
    result.observerCallback([{ type: 'childList', addedNodes: [
        added, { nodeType: 1, querySelectorAll() { return [nested]; } }, { nodeType: 3 },
    ] }]);
    assert.equal(added.href, destination);
    assert.equal(nested.href, destination);
    added.href = redirect;
    result.observerCallback([{ type: 'attributes', attributeName: 'href', target: added }]);
    assert.equal(added.href, destination);
    result.observerCallback([{ type: 'attributes', attributeName: 'href', target: added }]);
    assert.equal(added.href, destination);
});

test('leaves unrelated links and invalid or unsafe destinations unchanged', () => {
    const hrefs = [
        'https://www.merrell.com/CA/en_CA/home',
        'https://go.redirectingat.com.evil.example/?url=https://www.merrell.com/',
        'https://other.example/?url=https://www.merrell.com/',
        'https://go.redirectingat.com/',
        ...['', 'not a url', '/relative', 'javascript:alert(1)', 'data:text/html,test',
            'https://user:pass@example.com/'].map(value => `https://go.redirectingat.com/?url=${encodeURIComponent(value)}`),
    ];
    const links = hrefs.map(anchor);
    run({ links });
    assert.deepEqual(links.map(link => link.href), hrefs);
});

test('forces dark theme and injects sponsored hiding rules', () => {
    const result = run();
    assert.equal(result.theme(), 'dark');
    assert.match(result.nodes[0].textContent, /\.sponsored-offer/);
    assert.match(result.nodes[0].textContent, /\.ad_sponsored_deal/);
});

test('re-applies dark theme when the site changes data-theme', () => {
    const result = run({ theme: 'light' });
    assert.equal(result.theme(), 'dark');
    result.observerCallback([{ type: 'attributes', attributeName: 'data-theme' }]);
    assert.equal(result.theme(), 'dark');
});

test('hostname guard ignores unrelated sites', () => {
    const result = run({ href: 'https://evil-redflagdeals.com/' });
    assert.notEqual(result.theme(), 'dark');
    assert.equal(result.nodes.length, 0);
});

test('persists the site dark-mode cookie for future requests', () => {
    const result = run({ cookie: 'loggedin=1' });
    assert.match(result.cookie(), /rfd_dark_mode=1/);
});

test('adds homepage dark overrides only on the main site', () => {
    const home = run({ href: 'https://www.redflagdeals.com/' });
    const forums = run({ href: 'https://forums.redflagdeals.com/hot-deals-f9/' });
    assert.match(home.nodes[0].textContent, /\.image-wrapper/);
    assert.doesNotMatch(forums.nodes[0].textContent, /\.image-wrapper/);
});
