# StoryBridge sales hiring project

## December 25, 2026 · First local release

The source is the private `pregeeth/sales-candidate-review-app-oai` repository in `~/Documents/ChatGPT/Sales Applicant Review & Prioritization`. This is a standalone hiring application. It has no connection to school data, StoryBridge product accounts, CRM or email delivery.

The [candidate experience](../src/Candidate.tsx) accepts one PDF, four sales experience selections, four district scenarios and two written examples. The [admin experience](../src/Admin.tsx) defaults to identity masking and prioritizes A, then B, then Not recommended. Every record remains reviewable. Each human decision retains the original suggestion and adds a dated note. Administrator accounts use the [private CLI](../server/admin.ts). OAuth is deferred.

[Rubric 1.0.0](rubric.md) reflects the working assumption that each founding seller owns prospecting through close in a nationwide U.S. district territory. The title, estimated completion time, provisional weights and thresholds are design choices. The application never requests race or gender. Only eight structured answers receive points. Uploaded documents, free text and identity fields stay out of scoring.

**Verification.** A clean npm install, production build, formatting checks and 13 tests passed. Tests include all 65,536 answer combinations, identity invariance, cross-origin and unauthenticated denials, PDF checks, retry handling, SQLite restarts, concurrent review conflicts and tier changes. Browser testing used fictional data and covered desktop and phone layouts, PDF upload and download, receipt-to-queue matching, recommendations, overrides, saved history and reauthentication with an unsaved note.

**Next.** Use the disposable demo for calibration. Confirm job terms, actual work locations, a monitored recruiting contact and the applicant notice. Complete [the hiring checklist](hiring-checklist.md) and [hosting controls](server.md) before public intake. No public deployment, applicant outreach or hiring action occurred.

## December 25, 2026 · Reviewing both screens

Verified the local [candidate form](http://127.0.0.1:4173/), [sample PDF](http://127.0.0.1:4173/sample.pdf) and [admin sign-in](http://127.0.0.1:4173/admin). The demo sign-in returned eight fictional applications. To review one submission from both sides, submit fictional answers and choose **Review this demo application** on the receipt. Choose **Open demo dashboard** if prompted, then **Score details**. If the preview stops, run `npm run demo` from this repository. Restarting creates a fresh dataset.
