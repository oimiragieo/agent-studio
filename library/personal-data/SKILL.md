---
name: personal-data
description: "Use when an app collects names, emails, location, photos, payments, health or children's data, or someone asks about GDPR, CCPA, HIPAA, COPPA, cookie banners, privacy policy, 'delete my account', data export, tracking or a data leak. Covers what to ask, which copies get forgotten, consent that works, age checks, vendors and AI services, and when to get a lawyer. Not legal advice."
from: ecc/hipaa-compliance, ecc/healthcare-phi-compliance, agent-studio/regulatory-compliance, agent-studio/legal-advisor, agent-studio/compliance-checker
---

# Personal data

The database is usually fine. The leaks are in the copies: logs, error reports, analytics, email tools, AI prompts, backups. The cheapest protection is not to collect the thing.

This is engineering help, not legal advice. You can say what the code does. Never tell the person that they "are compliant", and never write that claim on their site.

## Ask first

- Who are the users, and in which countries do they live? The users' location counts, not only the company's.
- Can children use it, or is it made to appeal to them?
- Does it touch health, sex life, religion, politics, ethnic origin, biometrics, exact location, money or government ids? These have stricter rules in many places.
- Who else receives data: hosting, email, analytics, ads, support chat, AI service?
- What is each field for? No answer means: do not collect it.

## Get a lawyer before launch when

- children are among the intended users
- health data, biometrics or background checks are involved
- data is sold, shared for advertising, or used to train a model
- the app makes decisions about jobs, credit, housing, insurance or care
- a customer sends a data processing agreement, a HIPAA business associate agreement or a security questionnaire to sign
- **data may have leaked. Same day.** The clocks are short: under GDPR, 72 hours from becoming aware to tell the authority, unless a risk to people is unlikely. Others differ, and contracts can be shorter.

Bring them the data map below. It saves most of the first bill. Rules and deadlines change, so check the official text for the country and write down the date you checked.

## Make the map from the code

One line per kind of data: field, purpose, where stored, who can read it, who receives it, when deleted. Take it from the schema, forms, outgoing requests and SDK list, not from the privacy policy. Then compare: a policy that says less than the code does is a problem in itself. Do not copy another company's policy.

## Collect less

- Ask for a year of birth or "over 18" instead of a full date, a region instead of coordinates, a display name instead of a legal name.
- Photos carry location and device data. Strip it when they are uploaded.
- Set an end date for each kind of data and a job that enforces it. "We keep it while needed" never deletes anything.
- A hashed email or phone number is still personal data. It can be guessed back and matched. So are IP addresses and device ids in many places.
- Never copy production data into test or demo systems. Use made-up data.

## Where it leaks

- **Error trackers and session replay** record request bodies, form fields, headers and local variables. Turn that off or block by default, then allow single fields.
- **URLs:** emails, names and search terms in a path or query end up in logs, history and the referrer sent to others.
- **Page addresses and titles sent to ad or analytics tools.** "/book/hiv-test" plus an IP address is health information. No ad pixels on pages about health, on forms or behind login.
- **Notifications and email subjects** show on locked screens. "You have a new message", not the content.
- **AI services:** a prompt is a transfer to another company. Before sending personal data, know its terms on storage, training and region, and send only the fields needed. Your own prompt logs and search vectors are copies too.
- **Browser storage and shared devices:** nothing sensitive in `localStorage`. Clear cached data at logout.
- **Reports about small groups:** "1 person in this team is on sick leave" names somebody. Hide small counts.
- Disk encryption helps against stolen disks. It does nothing against a query without an owner check.

## Consent and tracking

- In the EU, UK and similar places, with few exceptions, nothing that is not strictly needed may load or store data before the person agrees. A banner that appears while the scripts already run is decoration. The UK since 2026 allows some uses, such as narrow visit statistics, if people are told and can object.
- "Reject" is as easy as "Accept", nothing is pre-ticked, each purpose is separate, and it can be withdrawn later in the same place. Store what was agreed, when, and which text was shown.
- Consent is not the answer to everything. Delivering an order needs no consent box. Marketing does in many places.
- US state laws often work by opting out of sale or sharing instead, and some require honouring the browser's Global Privacy Control signal.

## Export, correct, delete

- Build these early. Common deadlines: one month under GDPR, 45 days under the California law, with limited extensions.
- Check that the requester is the user. An export sent to the wrong person is itself a leak. Do not ask for an id card if a login is enough.
- The export holds this person's data without exposing others who appear in the same threads.
- **Delete means every copy:** main tables, files, search index, vectors, caches, analytics, error tracker, email and support tools, AI provider, data warehouse. A `deleted_at` column alone hides data and does not delete it.
- Backups may expire on their own schedule. Keep a list of deleted ids and apply it again after every restore, or deleted people come back.
- Some records must stay, such as invoices. Keep only those fields, block other use, and tell the user.

## Children

- In the US, COPPA covers under 13: verifiable parental consent before collecting. It applies to services aimed at children, and to others once they actually know. In the EU the age for consent to online services lies between 13 and 16, by country. Other places set 18 for some rules.
- A line in the terms saying "13+" is not an age check. Ask for age neutrally, without hinting at the right answer, and do not let the back button offer a second try.
- For a child's account, defaults are: private profile, no ads by behaviour, no exact location, no contact by strangers, no public photos.
- A child who is not allowed in: keep nothing from the attempt.

## Health

- HIPAA covers US care providers, insurers and the companies working for them. Most wellness apps are outside it, but then other rules apply, such as the FTC's breach rule and state health privacy laws. "HIPAA does not apply to us" is not "no rules".
- Where HIPAA does apply: no patient data goes to a vendor before a signed business associate agreement, and that includes hosting, logs, email, support and AI. The agreement often covers only certain products and settings. Read which ones.
- Log every view and export of a record, not only changes: who, which record, when, why. Store field names, not the old and new values, or the log becomes a second patient file.
- Database rules that forbid updates on the log do not bind the table owner or service key. If the log must stand as evidence, send it to separate storage where the app can only append.

## Prove it

- Make a test user with an odd, searchable name and email. Use every feature, cause an error, contact support. Then search logs, error tracker, analytics, email tool and AI logs for that name. Each hit is a copy to remove or to put on the map.
- Delete that user and search again, database and file storage included.
- Open the site in a fresh browser profile with the network panel open. Before any click, no request may go to tracking or ad hosts. Click "Reject", reload, look again.
- As user B, ask for user A's export and files.
- False pass: the account page says "deleted" while only the login is gone.
