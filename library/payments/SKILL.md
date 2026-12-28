---
name: payments
description: Use when taking money online, such as checkout, a shop, subscriptions, invoices, refunds, credits, payouts or a double charge, with Stripe or another provider. Covers hosted checkout, webhooks, idempotency keys, orders paid once, partial refunds, disputes, daily reconciliation, currencies, card data you must never store, and safe testing.
from: agent-studio/fintech-engineer, agent-studio/medusa, ecc/customer-billing-ops, ecc/finance-billing-ops, ecc/production-audit
---

# Payments

The happy path works on the first day. Money is lost in the other cases: the webhook that comes twice, late, or never, the retry after a timeout, the second refund. Treat the provider as the record of what was paid, and your database as the record of what was ordered and delivered.

## Ask the person first

- What is sold, to which countries, in which currency, once or as a subscription? Who handles VAT or sales tax? If nobody, compare a "merchant of record" service, which sells on their behalf and handles tax, with a plain payment provider.
- Is it digital content inside a phone app? App store payment rules may apply.
- The refund rule, how long access lasts after a failed renewal, and who answers disputes, which have deadlines.
- Does money pass through to other sellers? Use the provider's marketplace product. Holding other people's money yourself can need a licence, which is a question for a lawyer.
- They create the provider account and put the secret keys into the host's settings themselves. Never ask for a live key in chat.

## Choose

- Hosted checkout page and hosted customer portal by default. They cover wallets, 3-D Secure, receipts, card updates and cancelling. Embedded fields only for a real design need.
- If a shop platform already owns cart and orders (Medusa, Shopify, WooCommerce), configure its payment plugin. Do not build a second path to money beside it.
- One-off sales need tables for orders, payments, refunds and webhook events. Add an append-only double-entry ledger only when you hold balances, credits or money owed to others.
- Do not start on an older charge-with-token API because an example uses it. Open the provider's current guide and pin the API version.

## Never store, never log

- Full card number, security code, magnetic stripe data or PIN. The security code must not be kept after authorisation, not even encrypted.
- Fine to keep: provider ids, brand, last four digits, expiry, amount, currency, status.
- A card field posting to your own server puts the whole system in scope for card security audits (PCI DSS). Keep fields on the provider's page or in its iframe.
- Keep session replay, chat and analytics scripts off the payment page. Do not log full webhook bodies, since they hold names and addresses.

## Amounts

- Integers in the currency's smallest unit, always stored next to the currency code. No floats.
- Smallest unit is not always 1/100. JPY has 0 decimals, KWD has 3, and providers have their own exceptions. Use the provider's currency table. Never hard-code `/ 100`.
- The server works out the price from its own catalogue. The browser sends product ids and quantities only.
- Round once, at a defined place. When splitting a discount or tax over lines, give the leftover units to some lines so the lines add up to the total. Store price, tax and discount as charged, not a link to today's price.

## Taking a payment

1. Save the order as `pending`, with amount and currency, before calling the provider.
2. Create the checkout with your order id in its metadata and an idempotency key built from that order and attempt number. A key with a timestamp or random value per call does nothing.
3. In the Stripe Node library the key goes in the second argument, `{ idempotencyKey }`, not in the body. The library's own network retries do not cover a retry by your job or your user.
4. After a timeout, repeat with the same key. After a decline, use a new attempt number, because the old key replays the decline. Keys expire (Stripe: from 24 hours), so for an old unknown attempt look the payment up first.
5. The return page proves nothing. It can be opened by hand, or never open. Show "confirming your payment" and read the order's state.
6. Mark paid only from a verified webhook or a server-side lookup, after comparing amount and currency with the order.

## Webhooks

- Verify the signature on the raw bytes, before any JSON parser. "Signature verification failed" with the right secret nearly always means the body was parsed first. The local forwarding tool, test mode and live mode each have their own secret.
- In one transaction: insert the event id under a unique constraint and apply the change. "Look up, process, then record" applies twice when two copies arrive together. Recording first in a separate commit loses the event if the process dies.
- Event ids are not enough. Two different events can describe one payment. Guard the change itself, with a unique provider payment id and this, acting only when one row changed:

```sql
UPDATE orders SET status = 'paid', paid_at = now()
WHERE id = $1 AND status = 'pending';
```

- Email, licence and shipping go through a queue written in the same transaction, not inside the handler.
- Order of arrival is not guaranteed. Fetch the current object from the provider instead of trusting the event's snapshot.
- Return 2xx only after the commit, and quickly. Return 5xx when you failed, so the provider tries again. An unknown event type is a 2xx.
- "Checkout completed" is not "paid" for bank debits and other slow methods. With Stripe, check `payment_status`, and also handle `checkout.session.async_payment_succeeded` and `checkout.session.async_payment_failed`.
- The webhook endpoint has its own API version, separate from the one pinned in your client. Fields move between versions.

## Refunds and disputes

- Create a refund row first and use its id as the key. Order plus amount is a bad key: two real partial refunds can be equal.
- Lock the payment row and check that refunds, pending ones included, do not exceed the amount captured.
- A refund can be pending and can fail later. Listen for it. Fees are often not returned.
- If the customer has already opened a dispute, do not refund as well, or you can pay twice. Answer or accept the dispute.
- Decide what a refund does to access, stock and credits. The provider will not do it for you.

## Subscriptions

- Copy the provider's state into your database and derive access from it in one function. Decide each state: trial, active, past due, unpaid, paused, cancelled at period end.
- Two open tabs make two subscriptions. Keep one provider customer per account and allow one live subscription, both with unique constraints.
- "Per seat" is true only if the quantity bought limits something in the code. Check before writing it on a pricing page.
- Before fixing a "charged twice" complaint, find out which it is: duplicate checkout, a second seat or account, a renewal, or a pending authorisation that will drop off. Then refund only the affected charge.
- Any live refund, cancellation or charge: show customer, amount and currency, and wait for a yes.

## Reconcile every day

- List the provider's payments and refunds for the last few days and compare both ways: paid there but not here, paid here but not there, different amounts. This also repairs lost webhooks.
- Alert on orders stuck in `pending` beyond the slowest payment method.
- The bank payout is payments minus fees, refunds and disputes. Store gross, fee and net separately, or the books never match.
- Correct mistakes with a new reversing entry. Never edit or delete a money row.

## Prove it

- Send one signed event 20 times in parallel: one paid order, one email. One after another passes even when the code is wrong.
- Send events in the wrong order. Stop the server, pay, start it again: the order still becomes paid.
- Try a decline, 3-D Secure, a closed browser after paying, a slow method, two partial refunds and one refund too many. Use the provider's test cards and its test clock for renewals.
- Change the price in the browser request. The charge must not change.
- Search logs and database for the test card number. Nothing may be found.
- At startup, refuse live keys outside production and test keys in it. A mocked provider that always says "succeeded" is a false pass. Go live with one small real purchase and refund, made by the person.
