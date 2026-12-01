// ==UserScript==
// @name         Sun Life Claims
// @namespace    https://github.com/XBadFellaX/NeonQuark
// @version      1.0.0
// @homepageURL  https://github.com/XBadFellaX/NeonQuark
// @downloadURL  https://github.com/XBadFellaX/NeonQuark/releases/latest/download/sunlife-claims.user.js
// @updateURL    https://github.com/XBadFellaX/NeonQuark/releases/latest/download/sunlife-claims.user.js
// @description  Save new Sun Life claim statement PDFs in one click, skipping ones already saved.
// @include      https://www.sunnet.sunlife.com/client-coverage/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
    'use strict';

    if (location.hostname !== 'www.sunnet.sunlife.com' || window.top !== window) return;

    const SAVED_KEY = 'neonquark-sunlife-saved';

    // The chosen folder is remembered in IndexedDB so it is picked only once.
    function idb(mode, fn) {
        return new Promise((resolve, reject) => {
            const open = indexedDB.open('neonquark-sunlife-claims', 1);
            open.onupgradeneeded = () => open.result.createObjectStore('kv');
            open.onerror = () => reject(open.error);
            open.onsuccess = () => {
                const req = fn(open.result.transaction('kv', mode).objectStore('kv'));
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            };
        });
    }

    async function folder() {
        let dir = await idb('readonly', (s) => s.get('dir'));
        if (dir && (await dir.requestPermission({ mode: 'readwrite' })) === 'granted') return dir;
        dir = await showDirectoryPicker({ id: 'sunlife-claims', mode: 'readwrite' });
        await idb('readwrite', (s) => s.put(dir, 'dir'));
        return dir;
    }

    // With a folder: skip names already in it, write new PDFs there.
    async function folderTarget() {
        const dir = await folder();
        return {
            label: dir.name,
            async has(name) {
                try {
                    await dir.getFileHandle(name);
                    return true;
                } catch {
                    return false;
                }
            },
            async save(name, pdf) {
                const file = await (await dir.getFileHandle(name, { create: true })).createWritable();
                await file.write(pdf);
                await file.close();
            },
        };
    }

    // Without folder access (Android, older browsers): use normal downloads and
    // remember saved names in this browser.
    function downloadsTarget(nativeClick) {
        const saved = new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'));
        return {
            label: 'Downloads',
            async has(name) {
                return saved.has(name);
            },
            async save(name, pdf) {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
                a.download = name;
                nativeClick.call(a);
                setTimeout(() => URL.revokeObjectURL(a.href), 60000);
                saved.add(name);
                localStorage.setItem(SAVED_KEY, JSON.stringify([...saved]));
            },
        };
    }

    // One statement per sequence + date; several table rows can share one.
    function statements() {
        const seen = new Map();
        for (const a of document.querySelectorAll('a[href*="claimstatement"]')) {
            const q = new URL(a.href, location.href).searchParams;
            const seq = atob(q.get('sequence') || '');
            const d = atob(q.get('date') || '');
            if (!/^\d+$/.test(seq) || !/^\d{8}$/.test(d)) continue;
            const date = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
            const button = a.closest('tr')?.querySelector('button');
            if (button) seen.set(`${date}-${seq}`, { date, button, name: `SunLife claim ${date} ${seq}.pdf` });
        }
        return [...seen.values()];
    }

    // The site's own Download button fetches the PDF and renews its short-lived
    // sign-in token as needed. Catch the blob it would save instead.
    let catcher = null;
    const nativeClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        if (catcher && this.href.startsWith('blob:')) {
            const done = catcher;
            catcher = null;
            fetch(this.href).then((r) => r.arrayBuffer()).then(done.resolve, done.reject);
            return;
        }
        return nativeClick.call(this);
    };

    function viaSite(button) {
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                catcher = null;
                reject(new Error('the site did not return a PDF'));
            }, 10000);
            catcher = {
                resolve: (buf) => { clearTimeout(timer); resolve(buf); },
                reject: (err) => { clearTimeout(timer); reject(err); },
            };
            button.click();
        });
    }

    // Sun Life's PDF service often answers 500 (its own button shows
    // "something went wrong"), so try a few times with a pause.
    async function download(button) {
        for (let attempt = 1; ; attempt++) {
            try {
                return await viaSite(button);
            } catch (err) {
                if (attempt === 4) throw err;
                await new Promise((r) => setTimeout(r, 3000));
            }
        }
    }

    async function run(status) {
        const list = statements();
        if (!list.length) {
            status.textContent = 'No claims in the table yet';
            return;
        }
        const target = typeof showDirectoryPicker === 'function' ? await folderTarget() : downloadsTarget(nativeClick);
        let saved = 0;
        for (const s of list) {
            if (await target.has(s.name)) continue;
            status.textContent = `Saving ${s.date}…`;
            await target.save(s.name, await download(s.button));
            saved++;
        }
        status.textContent = `Saved ${saved} new, ${list.length - saved} already in ${target.label}`;
    }

    const status = document.createElement('button');
    status.type = 'button';
    status.textContent = 'Save new claim statements';
    status.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:99999;padding:10px 14px;'
        + 'background:#ffcb05;color:#000;border:0;border-radius:6px;font:600 14px sans-serif;cursor:pointer;';
    status.addEventListener('click', () => {
        run(status).catch((err) => {
            status.textContent = `Failed: ${err.message}`;
            console.error('[Sun Life Claims]', err);
        });
    });
    document.body.append(status);
})();
