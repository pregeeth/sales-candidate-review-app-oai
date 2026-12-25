# Running the hiring server

Use Node 24.12 or newer and a private, persistent directory on a local disk. Run the application and account commands from the project root under the same unprivileged OS account. Use the same `DATA_DIR` for both. The default is `./data`.

```sh
npm ci
npm run build
npm run admin -- reviewer
npm start
```

The administrator command prompts twice without displaying the password. Choose a unique password of 12–256 characters. Each administrator needs a separate username so decisions can be attributed. Usernames are case-insensitive. For provisioning, the command also accepts the password on standard input. Keep passwords out of command arguments, shell history and Git.

The default URLs are [candidate application](http://127.0.0.1:3000/) and [administrator sign-in](http://127.0.0.1:3000/admin). There is no public registration for administrators. Verify that the reviewer can sign in before opening applications.

Run `npm run admin -- reviewer --reset-password` to replace that user's password and revoke all of their sessions. To remove access, use that command with a long, randomly generated replacement and discard it. This keeps the reviewer name in past decisions. A future OAuth integration should bind a verified provider and immutable subject to an explicitly authorized reviewer. Keep the existing application, session and review checks.

## Data and access

- The database at `DATA_DIR/applications.sqlite` contains contact data, consent, answer indices, work samples, PDFs, scores, original rubric snapshots and reviewer notes. Each application starts in **Pending**. A later reviewer can change the priority or disposition. Each review adds an attributed revision and preserves the original assessment.
- SQLite uses a write-ahead log. The database file is owner-only on Unix. Protect the containing directory, temporary files, backups and downloaded PDFs as sensitive records. SQLite contents are unencrypted at the application layer. Use encrypted storage with narrow access and test restoration from consistent backups. Avoid copying a live database file independently of its write-ahead log.
- Credentials use individually salted scrypt hashes with N = 131072, r = 8 and p = 1. The server stores the SHA-256 digest of each opaque 256-bit session token. The browser receives an HTTP-only, Strict SameSite cookie with an eight-hour lifetime. Public mode adds Secure and the `__Host-` prefix. See [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- All writes require an exact same-origin browser Origin header. The API sends private, no-store cache headers. Only authenticated administrators can fetch names, scores, decisions, notes and files. Identity masking in the dashboard is a display aid. Authorized reviewers can access contact details. See [OWASP origin verification](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- The upload endpoint accepts one PDF up to 5 MiB. It checks the extension, media type, signature, end marker and document structure, and rejects encrypted PDFs, common script actions and embedded files. Parsing runs in a worker with a seven-second timeout. Downloads use a generated reference as the file name and force attachment handling. **These checks cannot certify that an uploaded document is safe.** Add malware scanning or isolated document conversion before opening untrusted uploads in production. Use an updated, sandboxed viewer. See [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).
- There is no automatic deletion, applicant messaging or rejection. Before collecting real records, establish a retention schedule, legal-hold process, access and deletion workflow, and a contact for corrections and accessibility requests. Include backups and downloaded copies in that workflow.

## Hosting boundary

`npm start` serves the built interface and API together. The default process binds only to loopback. A public launch needs a dedicated HTTPS origin, a trusted TLS reverse proxy and a persistent volume. Deploy a single server instance. Do not serve the repository or database directory as static files.

| Setting | Meaning |
| --- | --- |
| `DATA_DIR` | Private directory outside `public` and `dist`. Mount a persistent local volume in containers. |
| `HOST`, `PORT` | Default `127.0.0.1` and `3000`. A non-loopback bind requires `APP_ORIGIN`. |
| `APP_ORIGIN` | Exact HTTPS origin, for example `https://hiring.example.org`, without a trailing slash. Forward the original Host header and preserve Origin. |
| `TRUSTED_PROXY` | Optional Express trusted proxy address or CIDR, for example `127.0.0.1` for a dedicated local proxy. Only use with a proxy that overwrites client-supplied forwarding headers and blocks direct access to the backend. |

Throttle limits are process-local, per client IP. They allow 10 sign-in attempts per 15 minutes and 30 submissions per hour. Configure proxy trust carefully or all applicants behind one proxy may share a quota. Apply upstream request limits, monitoring, storage quotas and abuse prevention too. Configure the proxy to accept a 5 MiB PDF plus multipart overhead. Keep cookies, request bodies and résumé contents out of logs. Limit access to the admin site, ideally through an MFA-protected gateway.

`npm run demo` is for fictional data on loopback. Anyone who can reach the preview can sign in using the temporary demo credentials served by its session endpoint. Keep it off tunnels and shared networks. Never enter applicant data there.

## HTTP contract

| Method and path | Access and result |
| --- | --- |
| `GET /api/questions` | Public question text, answer labels, written prompts and version. Weights, reasons and verification prompts stay in the admin API. |
| `POST /api/applications` | Public multipart body with one JSON `data` field and one `resume` PDF. The server calculates the score and responds with a reference only. |
| `GET /api/session` | Username or null and, in disposable local preview only, temporary demo credentials. |
| `POST /api/login` | JSON username and password. Sets a session cookie on success. |
| `POST /api/logout` | Revokes the current session and clears the cookie. Returns 204. |
| `GET /api/rubric` | Admin rubric, thresholds and research links. |
| `GET /api/applications` | Admin summaries ordered by current tier, descending score and submission time. |
| `GET /api/applications/:id` | Admin detail with submitted evidence, original assessment and review history. |
| `GET /api/applications/:id/resume` | Admin PDF download. |
| `POST /api/applications/:id/reviews` | Admin JSON tier, decision, note and current revision. Returns the updated detail or HTTP 409 for a stale edit. |

## Submission retries

The candidate page generates a random UUID v4 in `data.submissionId` for each draft. Keep this identifier unchanged when retrying a lost response. The first successful request receives HTTP 201. A repeat with the same normalized application fields, rubric version, résumé name and PDF bytes receives HTTP 200 and the same reference, even after a server restart. Changed content with the same identifier returns HTTP 409 without exposing the original reference or applicant details. Each written response must contain at least one letter in any script.

Opening an existing database creates a separate `submission_keys` table without rewriting earlier applications. It links random draft identifiers to application IDs and stores no contact or file hashes. Deleting an application through a foreign-key-enabled connection also deletes its key. Older clients can omit the identifier. Their submissions and new drafts with different identifiers are independent applications.

Run `node --test tests/server.test.ts` to exercise the API with disposable databases, fictional records and generated PDFs.
