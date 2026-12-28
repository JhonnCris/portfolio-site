# Jhonn Crisler Lazar — portfolio

Use Node 24, npm ci, then node build.mjs. Serve only dist, for example with python -m http.server 4173 --bind 127.0.0.1 --directory dist. The old root index is unrelated to the production build.

Run node qa.mjs with Chrome installed. To check production append the HTTPS origin without a trailing slash. Screenshots and reports stay in previews locally. FormSubmit forwards contact requests to the approved address. Browser regression tests mock both failed and accepted submissions.

## Updating the site

Edit projects.json for text, order, technologies and screenshot references. Each record requires a unique URL-safe id, name, short label, summary, status, challenge, work, verification, stack, images, caption, need and two flow steps. Use trusted editorial content only. Match the id in demo.js with a scenario, guide and isolated renderer. Update project counts and QA scenarios when adding projects. Use cleared assets only. Set email in build.mjs only with an approved public address. A new recipient requires activation. Preview draft remains available for manual sending.

Build and test before pushing main. The Render Blueprint in render.yaml publishes dist on commits, using the Render URL for canonical links and social metadata. Check the live URL, sitemap, response headers and a missing route after release. Verify the account remains on the free tier and monitor included bandwidth and builds.

## Evidence and local acceptance

All previews reproduce selected workflows with in-memory data. Chrome tests at 1440 and 375 px exercised guides, fullscreen, browser Back, reset, gallery controls and these tasks. Both widths passed the initial workflow checks. Automated accessibility checks are partial evidence only.

| Project | Source and visual evidence | Task | Limitation |
|---|---|---|---|
| SSK Laundry | Pricing tests, staff API, synthetic captures | Review and save order | Sample rates |
| IskoLink | Catalog routes, schema, directory captures | Search, inspect and save | Fictional scholarships |
| LakbayLink | Trip planning tests, README, live homepage, directory and itinerary captures | Add a stop | Sample day only |
| DormFinder | Listing API, finder, local captures | Campus, radius, rent, walk | Fictional listings and estimated distances |
| WeDumbell | Payment tests, membership migrations, isolated local portal captures | Approve membership | No real payments |
| FoodTrack | Meal repository, Android captures and food images | Adjust, log, delete and restore | Recognition simulated |
| AgriBuddy | ESP32 firmware and bench frames | Trigger soil alert | Silent buzzer and no nutrient calibration |

Local mobile Lighthouse homepage lab run scored 96 performance, 100 accessibility, 100 best practices and 100 SEO. LCP 1.5 seconds and CLS 0.002. Field data unavailable. Map tiles require network access and are credited to OpenStreetMap contributors. No original systems are bundled.
