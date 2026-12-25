# StoryBridge sales hiring

A five-step candidate application and a private review queue for StoryBridge’s first two to three U.S. district salespeople. Candidates upload a PDF, answer eight structured questions and submit two short work samples. Reviewers see the suggested priority, the exact evidence behind the points and a history of human decisions.

## Try both experiences

Install Node.js 24.12 or newer, then run these commands in the repository root.

```sh
npm ci
npm run demo
```

1. Open the [candidate form](http://127.0.0.1:4173/). Use the sample PDF link and fictional contact information. Review and edit your responses before submitting. The receipt contains an application ID.
2. Visit the [admin sign-in](http://127.0.0.1:4173/admin) and choose **Open demo dashboard**. The demo starts with eight fictional submissions. The receipt also links directly to the submitted demo record.
3. Choose **Review next** to start with the highest-priority pending record. Read the examples, open **Score details** and check the interview prompts. **Show identity** reveals contact information and the résumé download. Change the tier if warranted, choose a decision and save the reason. Check **History** for the original suggestion and your review.

The preview uses a temporary database, loopback only and a fresh demo account per process. Anyone who can access the demo can see every record. Use fictional information only. Restart to reset. `npm run dev` runs the same preview.

## Scoring and final review

The [research and rubric](docs/rubric.md) explain the job analysis, sources, point values, exceptions and calibration plan. Eight multiple-choice answers are the only automated inputs. The [scoring code](shared/rubric.ts) runs on the server. There is no third-party model, web enrichment, résumé keyword scoring or demographic inference.

| Priority | Provisional rule | What to review |
| --- | --- | --- |
| Tier A | 80+ and minimums of 12 for closing, 9 for district approvals, 9 for pilot evidence | Verify first for outreach. |
| Tier B | 60–79 or an unmet A minimum at 80+ | Check next, especially the specific gap. |
| Not recommended | Under 60 | Check equivalent experience and work samples before making a decision. |

Every application starts pending. Names are hidden by default in the review interface. Free text and PDFs can reveal identity. An administrator can change any tier, record an interview, hold or decline decision, or leave the case pending. Saving a decision never sends a message or rejects anyone automatically. The weights and thresholds are hypotheses that need testing with reviewers and subsequent job performance.

## Persistent installation

Use a private data directory outside the web root. Copy `.env.example` to `.env.local` if you want to supply public hiring details for the build. Confirm the help address, work locations, compensation, deadline and privacy text before launch. Client variables prefixed with `VITE_` are public. Set server variables separately in the process environment.

```sh
npm ci
npm run build
npm run admin -- reviewer
npm start
```

The CLI prompts for a password twice and stores a salted scrypt hash. The persistent site defaults to [the application](http://127.0.0.1:3000/) and [admin sign-in](http://127.0.0.1:3000/admin). It starts empty and has no default credentials. OAuth is a future integration. No candidate account is required.

**Before accepting real applications**, complete the [hiring and compliance checklist](docs/hiring-checklist.md) and [server setup](docs/server.md). Use a dedicated HTTPS origin, a single server with encrypted persistent storage and backups, a scanning process for uploaded files, and appropriate record retention and deletion practices. The current PDF checks validate structure and reject selected active content. They cannot establish that a file is malware-free.

## Development

- `npm run check` checks formatting, runs the TypeScript and Vite build, and tests the rubric, review navigation and API. Tests use temporary SQLite files and loopback ports.
- `npm run format` applies the checked-in Prettier style.
- `src/` holds the React interfaces. `server/` serves the API and built client. `shared/` holds the contracts and versioned assessment.
- Keep credentials, databases, live applications and screenshots with applicant information outside Git. The StoryBridge wordmark and artwork are project assets.

See [project status](docs/PROJECT_CONTEXT.md) for the handoff.
