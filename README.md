# Jhonn Crisler Lazar — portfolio

Use Node 24, npm ci, then node build.mjs. Serve only dist, for example with python -m http.server 4174 --bind 127.0.0.1 --directory dist. The old root index is unrelated to the production build.

With Chrome installed run node qa.mjs http://127.0.0.1:4174 and node parity.mjs http://127.0.0.1:4174. To check production append the HTTPS origin without a trailing slash. Screenshots and reports stay in previews locally. FormSubmit forwards contact requests to the approved address. Browser regression tests mock both failed and accepted submissions.

## Updating the site

Edit projects.json for text, order, technologies and screenshot references. Each record requires a unique URL-safe id, name, short label, summary, status, challenge, work, verification, stack, images, caption, need and two flow steps. Use trusted editorial content only. Match each id to its apps/ directory and guide in demo.js. Update project counts and QA scenarios when adding projects. Use cleared assets only. Set email in build.mjs only with an approved public address. A new recipient requires activation. Preview draft remains available for manual sending.

Build and test before pushing main. The Render Blueprint in render.yaml publishes dist on commits, using the Render URL for canonical links and social metadata. Check the live URL, sitemap, response headers and a missing route after release. Verify the account remains on the free tier and monitor included bandwidth and builds.

## Preview boundaries

The viewer mounts one application on demand. A new frame resets its session. Keep local capture directories, API credentials, real accounts and private server code out of Git and dist. Test production with the same two scripts using the deployed origin. Inspect console output and screenshots, especially the Flutter canvas, before accepting a release.

| Project | Interactive path | Limits |
|---|---|---|
| SSK Laundry | Returning customer, wash, machine, cash, pickup and sales | In-memory staff session and configured fixture prices. Includes local bill payments. No administration or messages. |
| IskoLink | Find, save and track a scholarship | Catalog snapshot. Local tracker, eligibility and application details. |
| LakbayLink | Browse, save, route and plan stops | Catalog snapshot and local road graph. Multi-day itinerary stored in memory. |
| DormFinder | Choose campus, trace a walk and update a review | Fictional listings. Map tiles and optional campus routing need internet. |
| WeDumbell | Review payment and update inventory | Local records only. Period reports and CSV use local records. No settlement or external reporting. |
| FoodTrack | Browse local Filipino food references, adjust a serving and log a meal | Compiled Flutter QA client. No camera or live services. |
| AgriBuddy | Adjust sensor inputs and watch the OLED and indicators | Firmware simulation. Silent buzzer. |

Do not edit generated Flutter or bundled staff code by hand. Rebuild in an isolated workspace from the authorized frontend and synthetic adapters. Never distribute credentials, debug symbols or production configurations. Browser tests must intercept contact submissions.
