# Native IndexedDB browser conformance

This suite complements the fast `fake-indexeddb` unit tests with a real Chromium run against the built IndexedDB provider code.

## Run manually

Install the package dependencies, build the SDK, and make Chrome/Chromium available on the machine. The runner attempts common installation paths. Set `CHROME_BIN` to the browser executable when automatic discovery does not find it.

PowerShell:

```powershell
npm ci
$env:CHROME_BIN = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run test:browser
```

The test command runs `npm run build` first. It starts a loopback-only HTTP server, creates a temporary Chromium profile, launches the browser headlessly, waits for the page to report its result, then terminates the browser and removes the profile.

No Playwright, Selenium, WebDriver, or browser automation package is required. The runner uses Node.js built-ins and the installed browser binary.

## Coverage

The current real-browser fixture checks:

- Native database schema creation and migration-ledger validation.
- The first-party `IndexedDBAdapter` lifecycle, health result and migration report.
- Visibility across independent IndexedDB connections.
- Concurrent native read-modify-write transactions from separate connections.
- Transaction callback failure and rollback.
- Exact MajikMoney serialization/revival through the provider codec.
- Main-thread and dedicated module-worker writes to the same record.
- IndexedDB adapter namespace backup/restore, checksum rejection and unrelated-namespace preservation.
- Native `versionchange`, blocked upgrade, upgrade completion, close/reopen behavior.

The browser suite executes native journal posting and General Ledger projection through two independent IndexedDB adapters in Chromium. The shared provider conformance suite continues to cover the fuller cross-provider period-policy, reversal and reporting-snapshot workflows; those additional accounting cases are not all duplicated in the browser fixture.

## Evidence boundaries

A passing Chromium run does not establish:

- Cross-browser compatibility.
- Quota exhaustion or eviction resistance.
- Persistence after user/site-data clearing.
- Power-loss or unexpected browser-process crash recovery.
- Independent-tab or multi-process guarantees beyond the tested connections and worker contexts.
- Production readiness or a true durable-storage guarantee.

Keep IndexedDB `durable` and `crossProcessConcurrency` capabilities conservative. Record the browser version, operating system, Node version, command, final commit SHA, executed checks and result in [Verification and Support Matrix](../../docs/architecture/VERIFICATION_AND_SUPPORT_MATRIX.md).
