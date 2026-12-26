# Browser tests

Run `npx playwright install chromium` once, then run `npm run test:e2e`. The 375 px navigation
test uses mocked APIs in Chromium. CI runs it alongside Vitest, including English and Albanian
translation parity.

Run the live test against a disposable stack containing Identity, Property, Maintenance,
Notifications and Mailpit. Seed the backend databases and replay Identity events after the
consumers have started. Use Identity's development or test environment to enable test checkout.
Allow the frontend origin `http://127.0.0.1:4173` on each backend.

Set `FACILITY_E2E_SEED_PASSWORD` to the Identity seed password and `FACILITY_E2E_MAILPIT_URL`
to Mailpit's HTTP URL. The test uses the standard service ports unless
`VITE_IDENTITY_URL`, `VITE_PROPERTY_URL`, `VITE_MAINTENANCE_URL` or `VITE_NOTIFICATIONS_URL`
provides a different API base URL. Include `/api/v1` in each supplied URL.

```sh
FACILITY_E2E_LIVE=true npm run test:e2e -- e2e/live-work-order.spec.ts
```

The live test checks service health and skips with a reason if services are unavailable.
It opens the platform failed-delivery view, verifies and pays for an account using the
sandbox and Mailpit, and takes a repair through reporting, assignment, a reply, completion
and reopening. It also checks access to a self-managed ticket from another client and Dispatch.

## Observed failures

- The first mobile run returned API mock responses for Vite module URLs containing `/api/`.
  The mock now matches only paths beginning with `/api/`.
- The first live run reached payment and activation but hit a Property access error during the
  first layout read. The activation path now retries that read while access is syncing.
- The next run reached reporting with an uncovered stairwell. The browser now sets coverage
  in the layout before reporting. Checking the radio immediately after clicking it was too
  early. The test now waits for the coverage response and then checks the selected value.
