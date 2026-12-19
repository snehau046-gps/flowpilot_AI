# FlowPilot AI

[Open the live demo](https://flowpilot-ai-amber-five.vercel.app) · CodeBharat 2026 PS-2 · Meridian Components

A simulated purchasing workspace. An employee submits a request, the app checks ten policies, and eligible people approve and release a mock order. All company data is fictional. No supplier receives a real email or payment.

## Try it in 90 seconds

1. Open **New laptop** in Recent workflows. The sample starts halfway through intake with a confirmed ₹70,000 price and missing evidence.
2. Choose **Act as Rohan Desai**, then **Update information**. Select two simulated quotes and **Save and recheck**.
3. Choose **Act as Ms Fernandes** and approve. The approval prepares a draft. It cannot release the order.
4. Choose **Act as Divya Bhat** and release the mock order. Look for PO-R001, a ₹3,10,000 Engineering balance and the decision history. Refresh to verify persistence.
5. Open **Intelligence** for calculated waiting times. Delivery has the longest elapsed wait. Finance approval has the longest approval wait.

For a full run from a raw email, open Simulation and reset to 3 November. Choose R001, click Analyse request, check the details, confirm the tax-inclusive amount and submit. Only reset if you want to replace the current browser’s simulation.

## Run locally

Install Node.js 24 and npm. From the project folder run

    npm ci
    npm run dev

Open http://localhost:3000 in a browser. A writable directory is needed for flowpilot.sqlite. Data is loaded from data/ automatically. Preserve the source files. The Python tools are supplied as reference. Their simulated equivalents record events in TypeScript.

    npm test
    npm run typecheck
    npm run build
    npm start

Use the same Node major version in deployment. The Next.js build uses webpack. To test the production demo storage locally, set SESSION_SECRET in .env.local and restart. Use a long random value and keep it private.

## Design

```mermaid
flowchart TD
  A[Inbox or free text] --> B[Local classifier or OpenRouter]
  B --> C[User verifies fields]
  C --> D[Policy and workflow engine]
  D --> E[Clarify or review]
  E --> D
  D --> F[Named approval]
  F --> G[Independent release]
  G --> H[Mock order and budget entry]
  D --> I[Audit history]
  H --> I
  J[Historical CSV] --> K[Wait time analytics]
```

- The Next.js front end uses React Flow, Recharts, Lucide, Inter and responsive CSS. The app uses a single screen shell and internal navigation.
- app/api/desk/route.ts handles POST requests for read, analyse, add, edit, advance, clarify, approve, reject, sample and reset. Zod validates commands. The service recomputes policy requirements and acting roles. Clients pass the latest revision when changing state.
- lib/engine.ts enforces purchase limits, evidence, self-approval controls, budgets, routing, leave, escalation and mock order release. A complete demo is stored as one versioned snapshot. SQLite and PostgreSQL use conditional revision updates to avoid double writes.
- lib/parser.ts uses a small multinomial Naive Bayes intent classifier, rules and amount extraction. Users should verify fields. Optional OpenRouter needs OPENROUTER_API_KEY and AI_MODEL on the server. On Vercel also set AI_ACCESS_CODE and enter that shared demo code in Settings. Never enter an API key in the interface. Live AI sends submitted text to the configured provider. Use fictional requests only.
- lib/data.ts reads 31 messages, 18 employee records, 10 registered vendors plus one unlisted onboarding candidate, 7 budgets, 10 policies and 2,475 historical events from 300 cases. Mean wait uses work_started_at minus became_ready_at. Processing uses completed_at minus work_started_at. Calendar hours differ from working-day deadlines.

## Deployment and limits

For Vercel choose Next.js, the repository root, Node 24 and npm run build. Set SESSION_SECRET in each target environment when DATABASE_URL is absent. Generate it locally with a password manager or a random byte generator. For redeployment use the linked repository or run npx vercel --prod from an authorised account.

- The hosted demo uses per-browser signed snapshots when DATABASE_URL is absent. The server checks the signature against a browser cookie. The snapshot lives in local storage. Use one browser and one tab per demonstration. Clearing cookies, changing hosts, expiry or rotating the secret can invalidate a demo. Clear the saved demo if prompted. An old signed snapshot can be replayed. This is unsuitable for real purchasing or multi-user accounting.
- For optional PostgreSQL, use a dedicated server-side DATABASE_URL and a database role permitted to create and access flowpilot_demos. This adapter is unverified against a live PostgreSQL service. It stores separate demos keyed by cookie. Use a dedicated database outside public API exposure.
- Role selection is a simulation, not an identity provider. Quotes are simulated counts, onboarding evidence is simulated confirmation, and supplier candidates come from the kit. Policy questions cover the baseline approval rule. Follow-up matching is heuristic. Sensitive information and real credentials do not belong in requests.
- Simulation advances on demand, Monday through Friday. Normal reminders and escalations occur after two and three working days. The demo assumes days one and two for urgent reminders and escalation. Escalation alerts a superior and preserves the original approval requirement. A conflicting, missing or repeated authority can require manual intervention. Exactly ₹50,000 needs manual interpretation under P-02.
- The sample gallery stages eight fictional requests together. Use a reset to exercise original scenarios independently. Each reset requires confirmation. Historical data is read-only.

See DEMO.md for the presentation sequence and tests/workflow.test.ts for regression cases.
