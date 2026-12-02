# Customer app: end-to-end scenarios

Every journey a customer can take through the mobile app, how it is covered, and the last result.

- **Sim** = run by hand in the iOS simulator against a local API (own database, `PAYMENT_PROVIDER=mock`,
  `MESSAGES_PROVIDER=dev` so login codes come from the API log).
- **Test** = automated: backend `vitest` on a real Postgres, mobile and web-admin `vitest` on pure logic.

Last run: 2026-12-02. ✓ = passes. **Fixed** = was broken, fixed in this round, then passed.

| # | Journey | What was checked | Covered by | Result |
|---|---------|------------------|------------|--------|
| 1 | Guest browsing | Home → movie → showtimes → seat map with no session; a guest account is created only on the first seat tap | Sim · `catalog.test.ts` | ✓ |
| 2 | Guest buys as guest | Gate → "Зочноор үргэлжлүүлэх" + email → checkout → pay; receipt to the contact email; coupons and points ask the guest to sign in | `bookings.test.ts`, `coupons.test.ts` | ✓ |
| 3 | Guest signs in by phone mid-purchase | Hold as guest → gate → phone code → email step **in the same sheet** → checkout with the same seats | Sim · hand-over tests in `coupons.test.ts`, `purchase-flow.test.ts` | **Fixed** (two sign-ins, seats lost) |
| 4 | Guest signs in by email mid-purchase | One email code → straight to checkout, same seats, hold timer refreshed | Sim · `coupons.test.ts` | ✓ |
| 5 | Signed-in buying | Seats → checkout (no gate) → pay → receipt, confirmation email, 1% points earned on the amount paid | Sim · `bookings.test.ts` | ✓ |
| 6 | Sign-up, sign-in, email-required gate | New phone account gets the email step; email account does not; gate never stacks twice and closes once verified; `email_taken` | Sim · `auth.test.ts`, `purchase-flow.test.ts` | **Fixed** (gate reopened after verifying) |
| 7 | Seat hold expires | Timer on map, gate and checkout; expired seats released with a message; sweeper frees them | `holds.test.ts`, `bookings.test.ts` (sweeper) | ✓ |
| 8 | Seat taken by someone else | Another account holds a seat → it turns taken live; released → free again, also after the app comes back from the background | Sim · `holds.test.ts`, `sse.test.ts` | **Fixed** (freed seat stayed taken after reconnect) |
| 9 | Leave and return mid-checkout | Cold restart → checkout keeps the seats; "Захиалга өөрчлөх" on pay → order cancelled, seats kept with their own timer, back to checkout | Sim · cancel tests in `coupons.test.ts` | **Fixed** (bounced back to the cancelled order) |
| 10 | Payment success / failure / cancel | Mock pay → tickets; "Амжилтгүй төлбөр (тест)" → failed, seats freed; late payment of a cancelled order → refunded, no tickets | Sim · `bookings.test.ts`, `coupons.test.ts` | ✓ |
| 11 | Coupons | Percent, fixed, 100% (free order, no payment); not found / disabled / expired / used up / already used / guest; admin create, duplicate code, disable; discount on checkout, pay, receipt, email, report | Sim · API · `coupons.test.ts`, web-admin `coupons.test.ts` | ✓ (new) |
| 12 | Spending points | 1 point = ₮1, up to 50% of the amount after the coupon; spent only when paid; other unpaid orders reserve theirs; a refund returns them | Sim · `coupons.test.ts` | ✓ (new) |
| 13 | Tickets list and detail | Upcoming list, ticket QR, Wallet/Calendar hidden for used or started showings | Sim · `tickets.test.ts`, `ticket-store.test.ts` | ✓ |
| 14 | Offline | API down: saved ticket opens with "Офлайн · …" note; lists show a retry state; 408/429 also fall back to the saved copy | Sim · `ticket-cache-core.test.ts` | ✓ |
| 15 | Account changes | Name, add/verify email, sign out (now frees held seats), sign in as another account clears cached data | Sim · `auth.test.ts`, `identity-change.test.ts` | **Fixed** (sign-out kept seats held) |
| 16 | Points page | Balance, member number, history with earn / reverse / redeem / restore | Sim · `coupons.test.ts` | ✓ |

## Not covered by a live run

- The web-admin coupons page was not opened in a browser (the API it calls was exercised directly, the page is
  covered by typecheck and helper tests).
- Real QPay: payments run on the mock provider.
