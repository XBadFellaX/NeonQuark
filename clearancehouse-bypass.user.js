// ==UserScript==
// @name         Clearance House Bypass
// @namespace    https://github.com/XBadFellaX/NeonQuark
// @version      1.0.0
// @homepageURL  https://github.com/XBadFellaX/NeonQuark
// @downloadURL  https://github.com/XBadFellaX/NeonQuark/releases/latest/download/clearancehouse-bypass.user.js
// @updateURL    https://github.com/XBadFellaX/NeonQuark/releases/latest/download/clearancehouse-bypass.user.js
// @description  Bypass The Clearance House 8-deal daily open limit and subscription redirect.
// @include      https://theclearancehouse.com/*
// @include      https://www.theclearancehouse.com/*
// @run-at       document-start
// @grant        none
// @noframes
// ==/UserScript==

(() => {
    'use strict';

    const LIMIT_STORAGE_KEY = 'tch_product_opens_v1';

    function safeReturnPath(candidate) {
        if (!candidate || typeof candidate !== 'string' || !candidate.startsWith('/') || candidate.startsWith('//')) {
            return null;
        }
        try {
            const url = new URL(candidate, location.origin);
            if (url.origin !== location.origin) return null;
            if (url.pathname === '/auth' || url.pathname === '/subscribe') return null;
            return `${url.pathname}${url.search}${url.hash}`;
        } catch {
            return null;
        }
    }

    function redirectIfLimitGate() {
        try {
            const current = new URL(location.href);
            if (current.pathname !== '/auth' && current.pathname !== '/subscribe') return false;
            if (current.searchParams.get('source') !== 'product_open_limit') return false;

            let target = safeReturnPath(current.searchParams.get('return_to'));
            if (!target) {
                const nestedRedirect = current.searchParams.get('redirect');
                if (nestedRedirect && nestedRedirect.startsWith('/') && !nestedRedirect.startsWith('//')) {
                    const nestedUrl = new URL(nestedRedirect, location.origin);
                    target = safeReturnPath(nestedUrl.searchParams.get('return_to'));
                }
            }

            if (!target) return false;
            location.replace(target);
            return true;
        } catch (error) {
            console.warn('[Clearance House bypass] Could not resolve return_to; leaving page available.', error);
            return false;
        }
    }

    function patchLimitStorage() {
        let localStore;
        try {
            localStore = window.localStorage;
            localStore.removeItem(LIMIT_STORAGE_KEY);
        } catch {
            return;
        }

        if (typeof Storage === 'undefined' || !Storage.prototype) return;

        const originalGetItem = Storage.prototype.getItem;
        const originalSetItem = Storage.prototype.setItem;

        Storage.prototype.getItem = function getItem(key) {
            if (this === localStore && key === LIMIT_STORAGE_KEY) {
                return null;
            }
            return originalGetItem.call(this, key);
        };

        Storage.prototype.setItem = function setItem(key, value) {
            if (this === localStore && key === LIMIT_STORAGE_KEY) {
                return;
            }
            return originalSetItem.call(this, key, value);
        };
    }

    patchLimitStorage();
    redirectIfLimitGate();
})();
