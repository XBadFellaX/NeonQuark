<p align="center">
  <img src="assets/neonquark.svg" alt="NeonQuark — personal scripts, small by design" width="100%">
</p>

<p align="center">
  <strong>A little collection of scripts I use personally.</strong><br>
  Small tools, quiet improvements, fewer repetitive steps.
</p>

---

## In the collection

| Script | What it does | Get it |
| :--- | :--- | :--- |
| **Clearance House Bypass** | Bypasses The Clearance House 8-deal daily open limit and its subscription redirect. | [Install userscript](https://github.com/XBadFellaX/NeonQuark/releases/latest/download/clearancehouse-bypass.user.js) |
| **Ion Drift** | A lightweight browser navigation helper for my everyday setup. | [Install userscript](https://raw.githubusercontent.com/XBadFellaX/NeonQuark/main/ion-drift.user.js) |
| **RFD Quiet** | Hides sponsored RedFlagDeals forum posts and ad slots, aligns dark theme on the homepage with the forums, and opens `go.redirectingat.com` deal links directly at their destination. | [Install userscript](https://github.com/XBadFellaX/NeonQuark/releases/latest/download/rfd-quiet.user.js) |
| **Sun Life Claims** | Adds a button on the Sun Life health page that saves every new claim statement PDF, retries Sun Life's flaky downloads, and skips statements already saved. | [Install userscript](https://github.com/XBadFellaX/NeonQuark/releases/latest/download/sunlife-claims.user.js) |
| **Neon Relay** | Verified direct APK downloads for Plezy on ARM64 and ARMv7 Android devices. | [Guide](NeonRelay/README.md) |

## Add to AdGuard

For the full **AdGuard for Android** app:

1. Open **Settings → Filtering → Extensions**.
2. Choose **Add extension → Import from file or URL**.
3. Paste a script URL ([Clearance House Bypass](https://github.com/XBadFellaX/NeonQuark/releases/latest/download/clearancehouse-bypass.user.js), [Ion Drift](https://raw.githubusercontent.com/XBadFellaX/NeonQuark/main/ion-drift.user.js), [RFD Quiet](https://github.com/XBadFellaX/NeonQuark/releases/latest/download/rfd-quiet.user.js) or [Sun Life Claims](https://github.com/XBadFellaX/NeonQuark/releases/latest/download/sunlife-claims.user.js)) and enable it.
4. Keep protection and HTTPS filtering enabled for your browser. Finish AdGuard's certificate setup if prompted.

You can also download the `.user.js` file and import it from your phone's storage. Clearance House Bypass, RFD Quiet and Sun Life Claims install from GitHub Releases (`latest/download/...`) because GitHub's `main` raw shortcut can sit on an old cached copy for a long time. Publish a new release asset when you bump the script version.

On desktop Chrome or Edge, Sun Life Claims asks once for a folder, then skips any statement whose file is already there. Where the browser can't open a folder, such as on Android, it saves to Downloads and remembers in that browser which statements it saved. AdGuard DNS alone cannot run userscripts; AdGuard for iOS does not provide this custom userscript manager.

## Small by design

- **Ion Drift is self-contained.** No dependencies, remote libraries, or build step. Neon Relay uses only the Python standard library.
- **Limited scope.** Ion Drift runs only on the pages listed in its metadata.
- **Flexible addresses (Ion Drift).** Follows single-part domain-extension changes automatically, including `www` variants, while ignoring unrelated hostnames. A changed site name or compound suffix requires an update.
- **No added telemetry.** No analytics or external collection service.
- **Easy to keep current (Ion Drift).** Update URLs are included for managers that support update checks.

## Local checks

With Node.js installed:

```sh
node --check clearancehouse-bypass.user.js
node --check ion-drift.user.js
node --check rfd-quiet.user.js
node --check sunlife-claims.user.js
node --test test-clearancehouse-bypass.cjs
node --test test-ion-drift.cjs
node --test test-rfd-quiet.cjs
node --test test-sunlife-claims.cjs
```

The tests cover decoding, domain-extension changes, hostname isolation, late-loading content, stale stored state, destination validation, cleanup, and, for Sun Life Claims, statement de-duplication, download retries and remembering saved statements.

With Python 3.12 or newer installed, the Neon Relay helper has its own offline suite:

```sh
python -m unittest discover -s NeonRelay -p "test_*.py"
```

## Personal toolkit

These scripts are written around my own setup and shared as-is. Page changes can require an update. Review the source before installing; disable a script in your manager whenever you want to stop it running.

<p align="center"><sub>NeonQuark · Personal scripts. Small by design.</sub></p>
