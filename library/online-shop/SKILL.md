---
name: online-shop
description: Use when someone wants to sell things online, open a web shop or store, add a cart, checkout or payments, or fix orders, stock, shipping, tax, returns or refunds. Covers hosted shop or own build, product pages, prices and stock on the server, paid orders by webhook, VAT and sales tax, consumer rights, returns, and test orders.
from: ecc/returns-reverse-logistics, ecc/inventory-demand-planning, ecc/production-audit, ecc/customer-billing-ops, ecc/customs-trade-compliance, agent-studio/medusa, agent-studio/fintech-engineer
---

# Online shop

The storefront is the easy part. Shops fail on what comes after the button: orders paid but not recorded, the last item sold twice, wrong tax, and returns nobody planned. Most people should not build this themselves.

## Ask first

- What is sold: physical, digital, made to order, food, age-restricted, second-hand? How many products and variants?
- Where is the seller based, and to which countries do they sell? This decides tax, law and carriers.
- Is the business registered? Has anyone bought yet?
- Who packs, who answers mail, who updates stock? The tools must suit that person.
- Where else is it sold (market stall, marketplace)? Shared stock is the hardest requirement here.

## Choose the smallest thing that sells

| Situation                                                        | Use                                                          |
| ---------------------------------------------------------------- | ------------------------------------------------------------ |
| Not sure anyone wants it, or 1 to 5 products                     | Payment links on a simple page, or a marketplace             |
| Normal catalogue, normal rules                                   | Hosted shop with a standard theme                            |
| Digital goods or software to many countries                      | A seller of record, who owes the VAT and sales tax for you   |
| Existing site or brand experience matters                        | Own pages, hosted checkout from the shop or payment provider |
| Pricing, configuration or stock logic no hosted shop can express | Own build on a commerce framework                            |

"We want full control" is not the last row. Ask what they need to do that the hosted shop cannot. Compare yearly cost with fees, apps and somebody's hours. For an own build, name who fixes checkout on a Saturday.

## Product page and checkout

- Real photos with scale, all variants, price with tax where required, stock, delivery cost and arrival date, and the returns rule in one line next to the button. A cost that first appears in checkout is a main reason people leave.
- Allow buying without an account. Offer the account after payment.
- Ask only for what delivery needs. Use proper `autocomplete` values. Do not reject names, postcodes or phone numbers by your own country's pattern.
- No fake stock counters, timers or crossed-out prices that were never charged.
- Keep the cart over a reload and login. If a price changed since, say so before payment.

## Own build: the money path

- The browser sends product IDs and quantities only. The server looks up price, discount, shipping and tax. Test it by editing the request.
- Money is an integer in the smallest unit, plus the currency. Not every currency has two decimals: yen has none, so dividing by 100 is wrong there.
- Card data never touches your server. Use the provider's hosted checkout or hosted fields.
- **An order is paid when the signed webhook says so, not when the success page loads.** Customers close the tab, and anyone can open that URL.
- Verify the signature on the raw body, before JSON parsing. Store the payment ID with a unique constraint and fulfil in the same transaction, because events arrive twice, late and out of order.
- With Stripe Checkout, `checkout.session.completed` can arrive with `payment_status` still `unpaid` for bank payments. Ship only when it is `paid`, or on `checkout.session.async_payment_succeeded`.
- An idempotency key belongs to the order attempt. A key with a timestamp in it protects against nothing. In the Stripe Node library it goes in the second argument, not among the payment fields.
- Take stock in one statement, then check that a row changed: `UPDATE variants SET stock = stock - 1 WHERE id = $1 AND stock >= 1`. Reserve when payment starts, release when the session expires. Set that time yourself.
- Copy name, price, tax rate and address into the order. Later edits to a product must not change old invoices.
- Reconcile daily: provider payments against orders. Alert on paid without an order.
- Rate-limit payment attempts. Criminals test stolen cards on small shops.
- Medusa v2: the workflow function only describes the steps. No `async`, no `await` on steps, no plain `if` on step results. Use `when` and `transform`.

## Tax and law

Rules change and depend on the country. Prepare the questions, let an accountant confirm, and never state a rate from memory.

- EU: consumer prices include VAT. For a business based in one EU country only, cross-border sales to consumers in other EU countries above 10,000 euros a year in total are taxed where the customer lives, reported through the One Stop Shop.
- US: sales tax depends on the state, often from 100,000 dollars of sales there. Marketplaces usually collect for sales made through them, not for your own site.
- Parcels across borders: duty-free limits for small parcels have been cut back, the US 800 dollar one among them. Check the current rule and show who pays duty before the order.
- EU consumers can cancel within 14 days of delivery without a reason, with exceptions such as custom-made or unsealed hygiene goods. Refund the standard delivery cost too. If you do not tell them, the period grows by up to a year. The UK is similar.
- EU: the last button must say that it obliges to pay. An online way to withdraw is required since June 2026. A sale price is measured against the lowest price of the last 30 days. Remove links to the EU dispute platform, which closed in 2025.
- Also check: seller identity on the site, product safety details in the listing, packaging registration (Germany requires it from the first parcel), and accessibility duties for shops in the EU.

## Delivery and stock

- Weigh and measure packed products before setting shipping prices. Carriers charge by volume too.
- Start with one or two countries and one carrier. Exclude destinations you cannot serve before payment. Batteries, liquids and food have carrier rules.
- Promise a date you can keep. If you will miss it, write first and offer a refund.
- Reorder when stock on hand + on order - promised falls to (daily sales x supplier days + safety stock). Looking at the shelf alone leads to ordering twice.
- If the shop says "in stock" and nothing sells, count the shelf.

## Returns

- Write the policy before the first sale: days, condition, who pays, how fast, which items are excluded. The law is the minimum.
- Steps: request, approval with address, received, inspected, refunded. Tell the customer at each.
- Refund the amount paid, to the original payment method, not today's price. Support partial refunds, and give back the right share of a discount.
- Put an item back in stock only after inspection. An automatic restock on refund sells broken goods.
- Faulty goods are a different case from a change of mind, with stronger rights and no return cost for the customer.
- For expensive goods, record the serial number at shipping and compare it on return.
- If shipping it back costs more than it is worth, refund and let them keep it.
- Record the reason. Many returns of one product mean a wrong photo, size table or description.

## Prove it

- In test mode, on a phone: buy, pay with a card that needs extra confirmation, a declined card, two of the last item from two browsers, close the tab right after paying, refund part, refund all.
- Send the same webhook twice: one order, one mail, one stock change.
- Then buy something with a real card, ship it to a friend, and have them return it.
- Compare order total, customer mail, invoice and provider dashboard to the cent, with a discount, two tax rates and foreign shipping.

False pass: the "Thank you" page appears. It says nothing about the order, the stock, the mail or the money. Look at those four.
