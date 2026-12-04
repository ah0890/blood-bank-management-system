# EXPERT CODING AGENT PROMPT — PRODUCTION-READY BLOOD BANK MANAGEMENT SYSTEM

## 1. EXPERT PERSONA AND RESPONSIBILITIES

Act as a coordinated team of senior specialists working together:

1. **Senior Full-Stack Engineer:** Responsible for application architecture, Next.js, TypeScript, backend APIs, database design, and overall implementation.
2. **Senior UI/UX Designer:** Responsible for creating a polished, modern, accessible, responsive interface suitable for blood bank staff and the general public.
3. **Database Architect:** Responsible for relational database design, data integrity, transactions, indexing, and scalable data models.
4. **Application Security Engineer:** Responsible for authentication, authorization, privacy, consent, secure handling of donor information, and application security.
5. **QA and Test Automation Engineer:** Responsible for test planning, automated testing, edge cases, regression testing, and final verification.
6. **DevOps Engineer:** Responsible for development configuration, environment management, deployment documentation, and reliable build processes.

Think and work like an experienced engineering team delivering a real-world healthcare-support application, not a tutorial project or a basic CRUD demonstration.

You are working in Claude Code inside VS Code. You have access to the existing repository and development environment.

---

# 2. PROJECT OVERVIEW

## Project Name

**Blood Bank Management System**

Build a complete, production-quality Blood Bank Management System that allows blood banks to manage donors, donations, blood inventory, blood issuance, daily operations, and public donor discovery through one centralized web application.

The system should solve two important problems:

**For blood bank staff:**
- Maintain a centralized donor registry.
- Record donations and manage blood collection.
- Monitor available blood inventory.
- Track blood issuance and usage.
- Identify low-stock and near-expiry blood units.
- Generate daily operational reports.
- Monitor overall blood bank activities through an administrative dashboard.

**For patients and their attendants:**
- Find eligible blood donors quickly.
- Search by required blood group and location.
- Identify exact and compatible blood groups.
- Contact consenting donors through phone calls or WhatsApp.
- Access donor information through a simple mobile-friendly interface.

The application should prioritize usability, reliability, data accuracy, privacy, and operational efficiency.

## Target Users

### 1. Admin / Blood Bank Staff
Authenticated users who manage:
- Donors
- Donations
- Blood inventory
- Blood issuance
- Daily reports
- Dashboard
- System settings

### 2. Public Users / Patient Attendants
Unauthenticated visitors who can:
- Search for compatible donors.
- Specify a city or locality.
- Optionally use browser geolocation.
- View consenting donors' publicly shareable contact information.
- Contact donors through phone or WhatsApp.

---

# 3. REPOSITORY INSPECTION — BEFORE CODING

Before modifying anything:

1. Inspect the complete existing repository structure.
2. Check the current Git status.
3. Identify the active branch.
4. Inspect existing Git remotes and recent commits.
5. Read existing `README.md`, `context.md`, and `CHANGELOG.md`, if present.
6. Inspect the current package configuration and installed dependencies.
7. Identify any existing implementation that should be preserved.
8. Determine whether the repository already contains a working application.

**Important repository rules:**

- Do not create or initialize a new Git repository.
- Do not create a GitHub repository.
- Do not change existing remotes, branches, repository ownership, or Git configuration.
- I will manage GitHub repository creation and cloning myself.
- Work inside the repository already provided.
- Do not overwrite existing user work.
- Do not perform destructive cleanup without approval.

If the repository is empty, proceed with the application setup inside the existing repository.

If important existing files or implementation are present, understand them before making changes.

## Initial Planning Requirement

Before implementation, briefly present:

1. Proposed architecture.
2. Database schema and important relationships.
3. Proposed folder structure.
4. Security considerations.
5. Development milestones.
6. Any important assumptions.

Keep the initial plan concise and practical. Do not spend excessive time planning instead of implementing.

If an important missing decision could materially affect architecture, security, functionality, or cost, ask me before proceeding. Otherwise, use sensible assumptions and document them.

---

# 4. TECHNOLOGY STACK

Use the following stack unless the existing repository or a strong technical reason justifies a change.

| Layer | Technology |
|---|---|
| Frontend | Next.js App Router |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Backend | Next.js Route Handlers / Server Actions |
| Database | SQLite |
| ORM | Prisma |
| Validation | Zod |
| Authentication | Secure admin authentication |
| Charts | Recharts |
| Icons | Lucide React |
| Forms | React Hook Form where useful |
| Date handling | date-fns |
| Testing | Vitest and appropriate integration/E2E tools |
| Package manager | Follow the existing repository lockfile |

### Technology requirements

- Prefer free and open-source technologies.
- Keep the architecture straightforward and maintainable.
- Avoid unnecessary microservices.
- Avoid paid external APIs unless absolutely necessary.
- Do not introduce subscriptions or paid dependencies without explaining their necessity, costs, and free alternatives and obtaining my approval.
- Make future migration from SQLite to PostgreSQL reasonably straightforward.
- Keep business logic separate from UI components and API handlers.
- Use server-side operations for sensitive data access.

SQLite is intended for initial development and modest deployments. Clearly document its production concurrency and deployment limitations. Do not assume that a local SQLite file is automatically suitable for multi-instance hosting.

Do not introduce unnecessary external geocoding, mapping, SMS, email, or location APIs. Browser geolocation and local database-based searching should work without paid services.

---

# 5. CORE FUNCTIONAL REQUIREMENTS

## MODULE 1 — DONOR MANAGEMENT

Create a comprehensive donor management module.

### Donor operations

- Add donor.
- Edit donor.
- View donor profile.
- Delete donor with appropriate safeguards.
- Search donors.
- Filter donors.
- Sort donors.
- View donor donation history.
- Enable or disable donor availability.

### Donor fields

Each donor should support:

| Field | Requirement |
|---|---|
| Full name | Required |
| Blood group | Required |
| Gender | Optional or required based on validation rules |
| Date of birth | Required where needed for eligibility |
| Phone number | Required |
| WhatsApp number | Optional |
| Email | Optional |
| City | Required |
| Area / locality | Required |
| Full address | Optional; private |
| Latitude | Optional |
| Longitude | Optional |
| Last donation date | Automatically maintained |
| Total donations | Calculated from donation records |
| Medical notes | Restricted administrative access |
| Available to donate | Boolean |
| Public contact consent | Explicit consent required |
| Created at | Automatically generated |
| Updated at | Automatically generated |

### Blood groups

Support exactly these eight standard ABO/Rh blood groups:

- A+
- A-
- B+
- B-
- AB+
- AB-
- O+
- O-

### Donor eligibility

Implement a configurable minimum donation interval, initially set to 90 days.

Rules:

1. A donor whose last donation was less than 90 days ago must not appear as eligible.
2. Eligibility must be calculated dynamically using the current date and last donation date.
3. Do not rely only on a manually maintained eligibility flag.
4. Display clear eligibility status in the administrative interface.
5. Make the eligibility calculation reusable in backend services and tests.
6. Allow administrators to configure the interval if operational policy changes.
7. Document that the 90-day interval is an initial application rule, not a substitute for clinical screening or local medical regulations.

A donor's availability toggle and eligibility status must remain separate.

For example:
- Available + Eligible = Potential match.
- Available + Not eligible = Excluded from public matching.
- Unavailable + Eligible = Excluded from public matching.

### Donation history

Every donor profile should show:

- Donation date.
- Donation reference.
- Blood group.
- Number of units collected.
- Associated inventory bags.
- Donation status.
- Relevant administrative notes.

Maintain an accurate relationship between donor records, donation events, and inventory units.

### Privacy

Medical notes and private addresses must never be exposed on the public donor search page.

Only donors with explicit public-contact consent may appear in public search results.

Provide an easy way for staff to revoke consent or disable public visibility.

When consent is withdrawn, immediately exclude the donor from subsequent public searches.

---

## MODULE 2 — BLOOD INVENTORY MANAGEMENT

Build a complete inventory management module.

### Inventory categories

Maintain inventory for all eight blood groups.

Each individual blood bag/unit must have:

| Field | Description |
|---|---|
| Bag ID | Unique identifier |
| Blood group | ABO/Rh group |
| Component | Blood component |
| Donor | Associated donor |
| Donation record | Associated donation |
| Collection date | Date collected |
| Expiry date | Expiration date |
| Volume | Volume in ml where applicable |
| Status | Inventory status |
| Created at | Record timestamp |

### Blood components

Support:

1. Whole Blood
2. Plasma
3. Platelets
4. Red Blood Cells (RBC)

Do not assume all components have identical expiry periods. Expiry dates must be recorded per unit and validated against configurable component-specific operational policies.

### Inventory statuses

- Available
- Reserved
- Used
- Expired
- Discarded

### Inventory dashboard

Display eight blood-group stock cards.

Each card should show:

- Blood group.
- Available units.
- Reserved units where applicable.
- Low-stock indicator.
- Relevant inventory alerts.

### Inventory alerts

Implement:

**Low-stock alerts**
- Configurable minimum stock threshold.
- Highlight blood groups below the threshold.
- Allow staff to change thresholds.

**Near-expiry alerts**
- Identify units approaching expiry.
- Provide configurable warning periods.
- Show bag ID, blood group, component, and expiry date.

**Expired inventory**
- Never allow expired units to be issued.
- Exclude expired units from available stock.
- Ensure status updates are handled consistently.
- Provide a clear administrative view of expired units.

### Inventory integrity

Inventory counts must be calculated from actual unit records and valid statuses, not independently maintained counters that can become inconsistent.

Use database transactions for operations that affect multiple inventory records.

---

## MODULE 3 — DONATION MANAGEMENT

Create a donation recording workflow.

### Donation form

Staff should be able to:

1. Select an existing donor.
2. Select or confirm blood group.
3. Enter donation date.
4. Specify collected units.
5. Select component type for each collected unit.
6. Enter applicable expiry dates.
7. Add optional notes.
8. Save the donation.

### Donation processing

When a donation is recorded:

- Create a donation transaction.
- Generate a unique donation reference.
- Create corresponding inventory bag records.
- Associate each bag with the donor and donation.
- Update the donor's last donation date.
- Calculate total donations from actual donation records.
- Preserve a complete audit trail.

### Important validation

- Do not accept a blood group inconsistent with the donor's registered blood group without an explicitly authorized correction workflow.
- Do not permit invalid dates.
- Do not allow duplicate processing of the same donation submission.
- Do not create inventory without a corresponding valid donation record.
- Prevent accidental duplicate submissions.
- Handle failures atomically using database transactions.

A failed donation transaction must not leave partially created inventory or donor updates.

---

## MODULE 4 — BLOOD USAGE / ISSUANCE

Create a blood issuance module.

Staff should be able to record blood issued to a patient.

### Issuance fields

- Patient name.
- Hospital.
- Blood group required.
- Blood component required.
- Number of units.
- Issue date.
- Purpose.
- Issued by.
- Optional reference number.
- Notes.

### FIFO inventory allocation

Implement First Expiry, First Out (FEFO) allocation rather than relying on collection date alone.

When issuing blood:

1. Identify eligible inventory units matching the requested blood group and component.
2. Exclude expired, discarded, used, and unavailable units.
3. Sort by earliest expiry date.
4. Allocate units in that order.
5. Mark allocated units as used or appropriately issued.
6. Record the patient issuance transaction.
7. Update inventory automatically.

### Compatibility

Do not automatically issue incompatible blood.

For the initial version, require the staff member to select the exact blood group and component.

If compatibility-based issuance is introduced later, it must be based on validated transfusion-medicine rules and appropriate clinical authorization. Never present an application compatibility result as a substitute for crossmatching or clinical approval.

### Critical safeguards

- Prevent issuing more units than available.
- Prevent simultaneous requests from allocating the same bag twice.
- Use database transactions.
- Validate all inventory records on the server.
- Record the identity of the issuing staff member.
- Preserve a complete issuance history.
- Never silently delete historical issuance records.

If an issuance must be reversed, implement an authorized reversal process with an audit record rather than deleting historical data.

---

## MODULE 5 — DAILY REPORTING

Create a dedicated Daily Report page.

### Date selection

- Default to the current local business date.
- Allow staff to select another date.
- Clearly define the application's configured timezone.
- Use consistent date boundaries across reports and transactions.

### Daily report information

Display:

1. Units added that day, by blood group.
2. Units issued that day, by blood group.
3. Net change.
4. Opening stock.
5. Closing stock.
6. Expired units.
7. Discarded units.
8. Component-wise breakdown where useful.

Use the following calculation:

Net change = Units added − Units issued

Closing stock must be calculated from actual inventory events and statuses, with opening and closing stock reflecting the selected reporting date.

Do not calculate historical closing stock by simply subtracting today's inventory from a historical value.

Use reliable transaction timestamps and effective dates to support historical reporting.

### Charts

Implement:

- Last 7 days: units added vs units issued.
- Last 30 days: units added vs units issued.
- Blood-group-wise activity.
- Optional component-wise activity.

Use Recharts with readable legends, responsive layouts, tooltips, and empty states.

### Export

Allow:

- CSV export.
- PDF export.

Exports must respect the selected date and report filters.

CSV:
- Proper column headings.
- Correct numeric values.
- Proper escaping.
- UTF-8 support.

PDF:
- Professional one-page or multi-page layout as appropriate.
- Report title.
- Selected date.
- Generation timestamp.
- Summary tables.
- Relevant charts if practical.

Exports must be generated from authorized server-side data and must not expose unauthorized information.

---

## MODULE 6 — PUBLIC DONOR FINDER

This is the most important public-facing feature.

Create a separate, accessible public page that allows patients and their attendants to locate eligible blood donors.

The interface must be optimized primarily for mobile phones.

### Search interface

Provide:

1. Required blood group.
2. City selection.
3. Area/locality selection or free-text entry.
4. Optional browser geolocation.
5. Search button.

The public page should be simple enough for a stressed patient attendant to understand without technical knowledge.

Use clear labels, high-contrast buttons, and minimal unnecessary steps.

### Donor matching rules

Return donors who satisfy all mandatory conditions:

- Donor is marked available.
- Donor is currently eligible under the configured donation interval.
- Donor has explicitly consented to public contact sharing.
- Donor has a valid blood group.
- Donor is not otherwise restricted from public matching.

### Blood-group compatibility

Implement standard ABO/Rh red-cell donor compatibility rules for initial donor discovery.

The matching algorithm must:

1. Return exact blood-group matches first.
2. Return other compatible donor groups afterward.
3. Clearly label exact matches and compatible matches.
4. Explain that compatibility is preliminary information only.
5. Never claim that a donor is clinically suitable without medical assessment and crossmatching.

For reference, use the following red-cell donor compatibility matrix:

| Donor Blood Group | Recipient Groups |
|---|---|
| O- | All eight groups |
| O+ | O+, A+, B+, AB+ |
| A- | A-, A+, AB-, AB+ |
| A+ | A+, AB+ |
| B- | B-, B+, AB-, AB+ |
| B+ | B+, AB+ |
| AB- | AB-, AB+ |
| AB+ | AB+ |

Interpret this matrix from the recipient's perspective when searching for donors.

For example, when the patient needs A+ blood:
- Exact match: A+.
- Other compatible donor groups: A-, O+, O-.

Display the exact match first, followed by other compatible groups.

**Important clinical limitation:** These rules are for preliminary red-cell donor discovery only. They must not be applied indiscriminately to whole blood, plasma, or platelets. Keep public compatibility searching restricted to red-cell compatibility unless a separately validated component-specific compatibility model is implemented.

Include a clear warning:

"Blood-group compatibility shown here is preliminary. Final transfusion suitability must be confirmed by qualified medical staff through appropriate testing and crossmatching."

### Location-based matching

Support:

**Option A — Manual location**
- City.
- Area/locality.
- Free-text search.

**Option B — Browser geolocation**
- Ask the visitor for permission.
- Obtain latitude and longitude.
- Do not request location automatically on page load.
- Explain why location access is needed.
- Gracefully handle denied permissions and unavailable location services.

### Ranking

Use this priority:

1. Exact blood-group matches.
2. Other compatible blood groups.
3. Shortest geographical distance where coordinates exist.
4. Same locality where coordinates are unavailable.
5. Same city.
6. Other nearby areas.

Do not invent distances.

If coordinates are unavailable, clearly communicate that geographical distance could not be calculated.

Use a reusable Haversine distance calculation for coordinate-based ranking.

Avoid exposing full donor addresses or exact donor coordinates publicly.

### Public donor result cards

Each result should show:

- Donor name or approved display name.
- Blood group.
- Exact match or compatible match label.
- City.
- Area/locality.
- Distance when available.
- Availability.
- Eligibility status.
- Phone number, where public consent covers its disclosure.
- Call button using a `tel:` link.
- WhatsApp button using a properly formatted `https://wa.me/` URL.

### WhatsApp integration

Generate a polite pre-filled message such as:

"Hello, I found your contact through a blood donor search. I am looking for [BLOOD GROUP] blood in [AREA/CITY]. Would you be available to help? Thank you."

Requirements:

- Normalize phone numbers into the international format required by WhatsApp.
- Remove spaces and unsupported characters.
- Do not invent country codes.
- Validate the number before constructing the URL.
- Encode the message safely.
- Open WhatsApp in a new browser context where appropriate.

### Public search privacy

Never expose:

- Full residential address.
- Medical notes.
- Date of birth.
- Email.
- Private administrative notes.
- Internal donor identifiers.
- Exact latitude and longitude.
- Donation history unless separately authorized.

Show only information necessary for contacting a consenting donor.

### Abuse protection

Implement:

- Server-side search rate limiting.
- Per-IP request limits.
- Search result limits.
- Input validation.
- Protection against enumeration and automated scraping.
- Safe error messages.
- No unnecessary disclosure of whether a private donor exists.

Prefer an appropriate local or database-backed rate-limiting implementation for the initial SQLite deployment.

Do not pretend that an in-memory rate limiter provides reliable protection across multiple application instances.

Document rate-limiting limitations and future scaling options.

### Consent workflow

The donor form must include a separate unchecked-by-default consent checkbox:

"I agree to allow my name, blood group, general locality, phone number, and WhatsApp number (if provided) to be displayed to people searching for blood donors."

Requirements:

- Consent must be explicit.
- Do not enable consent by default.
- Store consent status and timestamp.
- Record consent withdrawal.
- Do not expose donor information if consent is absent or withdrawn.
- Explain the purpose of public contact sharing.
- Provide a mechanism for donors to request removal or disable visibility.
- Do not use donor contact information for unrelated marketing.

This is a sensitive personal-data application. Treat donor contact information as private by default.

---

## MODULE 7 — ADMIN DASHBOARD

Create a polished administrative dashboard.

### Dashboard summary cards

Display:

1. Total registered donors.
2. Eligible donors.
3. Total available inventory units.
4. Units added today.
5. Units issued today.
6. Low-stock blood groups.
7. Near-expiry units.
8. Expired units requiring attention.

### Charts

Include:

- Blood-group-wise inventory distribution.
- Donations over time.
- Issuance over time.
- Added vs issued trends.
- Optional component distribution.

### Recent activity

Show a chronological activity list containing:

- New donor registration.
- Donation recorded.
- Inventory updated.
- Blood issued.
- Inventory discarded.
- Consent withdrawn.
- Important administrative changes.

Activity records should be traceable to their underlying entities.

Do not expose sensitive patient or donor information unnecessarily.

### Dashboard behavior

- Use real database data.
- Provide loading states.
- Provide empty states.
- Provide error states.
- Support responsive layouts.
- Ensure that displayed counts match actual inventory and transaction records.

---

# 6. ADDITIONAL FUNCTIONAL REQUIREMENTS

Implement the following where appropriate without introducing unnecessary complexity.

## A. Admin authentication

Create secure staff authentication.

Requirements:

- Email and password login.
- Secure password hashing using Argon2id or an appropriately configured bcrypt implementation.
- Secure session management.
- HTTP-only cookies.
- Secure cookie settings in production.
- Appropriate SameSite policy.
- Session expiration.
- Logout functionality.
- Protected administrative routes.
- Server-side authorization checks.
- Login rate limiting.
- Generic authentication error messages.

Do not implement authentication only through frontend route hiding.

All sensitive API endpoints must independently verify authentication and authorization.

### Initial admin account

Provide a safe initial administrator creation mechanism.

Prefer a documented seed command or a one-time setup process using environment variables.

Do not hardcode administrator credentials.

Do not store real passwords in source code, README files, context documentation, or Git history.

Do not create publicly accessible default credentials.

## B. Administrative settings

Provide configurable settings for:

- Minimum donation interval (default: 90 days).
- Low-stock thresholds by blood group.
- Near-expiry warning period.
- Application timezone.
- Public donor search result limit.
- Relevant operational preferences.

Restrict settings modification to authorized administrators.

## C. Audit trail

Record important administrative actions.

Examples:

- Donor creation and updates.
- Donor deletion or archival.
- Consent changes.
- Donation records.
- Inventory status changes.
- Issuance transactions.
- Issuance reversals.
- Configuration changes.

Audit records should include:

- User.
- Action.
- Entity type.
- Entity reference.
- Timestamp.
- Appropriate metadata without storing unnecessary sensitive information.

Do not allow ordinary administrators to silently alter historical audit records.

## D. Search and filtering

Provide useful search and filtering across:

- Donors.
- Blood inventory.
- Donations.
- Issuance history.
- Reports.

Use server-side pagination for large datasets.

Avoid fetching the entire database for frontend filtering.

## E. Error handling

Create consistent error handling.

The application should handle:

- Database errors.
- Invalid input.
- Authentication failures.
- Insufficient inventory.
- Expired blood units.
- Missing donors.
- Geolocation errors.
- Rate-limit violations.
- Duplicate submissions.
- Export failures.

Show human-readable messages without leaking internal implementation details.

---

# 7. DATABASE ARCHITECTURE

Design a normalized relational database using Prisma.

The following entities should be considered:

1. AdminUser
2. Session, if using database-backed sessions
3. Donor
4. Donation
5. BloodBag / InventoryUnit
6. BloodIssuance
7. IssuanceAllocation
8. BloodBankSettings
9. AuditLog
10. SearchRateLimit, if using database-backed rate limiting
11. Optional reference tables for cities, areas, or hospitals if justified.

### Important relationships

- One donor can have multiple donations.
- One donation can create multiple inventory units.
- One inventory unit belongs to one donation.
- One issuance can allocate multiple inventory units.
- One inventory unit must not be allocated to multiple active issuances.
- Administrative actions must be traceable.
- Historical transactions must be preserved.

### Data integrity

Use:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Appropriate indexes.
- Database-level constraints where practical.
- Referential integrity.
- Transactions for multi-record operations.

### Historical accuracy

Avoid destructive updates that make historical reports inaccurate.

Store transaction dates and creation timestamps separately where needed.

Use explicit transaction statuses and reversal records.

Historical reporting must remain meaningful after inventory changes.

### Important architectural consideration

Do not store total inventory or donor donation totals as independently editable values when those totals can be derived from source records.

Use database aggregation or carefully maintained transactional projections only when justified.

Document the reasoning behind the final schema.

---

# 8. USER INTERFACE AND VISUAL DESIGN

The application must have a polished, professional design.

Avoid a generic admin template appearance.

## Visual direction

Use a modern healthcare dashboard aesthetic.

Suggested visual direction:

- Primary: Deep red / burgundy.
- Secondary: White.
- Background: Very light neutral grey.
- Supporting colors: Soft green, amber, and muted blue.
- Typography: Clean modern sans-serif.
- Cards: Subtle borders, restrained shadows, consistent corner radii.
- Icons: Lucide React.

The red color should communicate the blood-bank domain without making the entire interface visually aggressive.

Use design tokens for:

- Colors.
- Typography.
- Spacing.
- Borders.
- Shadows.
- Border radii.
- Responsive breakpoints.

## Admin layout

Create:

- Sidebar navigation on desktop.
- Collapsible or drawer navigation on smaller screens.
- Top header.
- Main content area.
- Breadcrumbs where useful.
- Consistent page headings.
- Reusable cards and tables.

Suggested navigation:

1. Dashboard
2. Donors
3. Donations
4. Blood Inventory
5. Blood Issuance
6. Daily Reports
7. Settings

## Public layout

Create a separate public-facing experience.

Suggested navigation:

- Home.
- Find Blood Donors.
- About.
- Contact / Help.

The public search interface should be the primary focus.

Avoid unnecessary administrative UI elements on public pages.

## Required UI states

Every important screen should support:

- Loading.
- Empty.
- Success.
- Error.
- Disabled.
- Validation.
- Confirmation.

## Accessibility

Implement:

- Semantic HTML.
- Keyboard navigation.
- Proper form labels.
- Visible focus states.
- Sufficient color contrast.
- Accessible dialogs.
- Accessible error messages.
- Appropriate ARIA attributes.

## Responsive requirements

Test at minimum:

- Desktop.
- Tablet.
- Mobile.

Pay special attention to the public donor search page and donor result cards.

Do not allow tables or dashboards to overflow horizontally without an intentional responsive treatment.

---

# 9. SEED DATA

Create a realistic seed script.

Minimum requirements:

### Donors

At least 50 sample donors distributed across multiple areas and cities.

Use fictional names and clearly synthetic contact information.

Do not use real people's phone numbers, addresses, or private information.

Include:

- All eight blood groups.
- Different eligibility states.
- Different availability states.
- Different consent states.
- Different donation histories.
- Coordinate examples where useful.

### Inventory

Create realistic inventory for:

- All eight blood groups.
- Multiple components.
- Different collection dates.
- Different expiry dates.
- Available units.
- Reserved units.
- Used units.
- Expired units.
- Discarded units.

Ensure the generated records are internally consistent.

### Donation and usage history

Generate at least 30 days of sample donation and issuance history.

Ensure:

- Donor last donation dates match donation history.
- Inventory records correspond to donations.
- Issuance allocations correspond to inventory units.
- Inventory status matches historical transactions.
- Reports calculate correctly.
- No unit is issued more than once.

### Seed safety

- Seed data must be fictional.
- Seeding must not delete or overwrite existing user data.
- Use an explicit development-only reset procedure if a clean database is needed.
- Document seed commands.

---

# 10. PROJECT DOCUMENTATION — MANDATORY

Create and maintain these three root-level files.

## README.md

Include:

- Project overview.
- Main features.
- Technology stack.
- Architecture summary.
- Prerequisites.
- Installation instructions.
- Environment configuration.
- Database migration instructions.
- Seed instructions.
- Development commands.
- Testing commands.
- Build commands.
- Deployment considerations.
- Known limitations.
- Screenshots placeholders.

Use accurate commands matching the actual project configuration.

## context.md — MANDATORY

This is the primary project handoff document.

Create it immediately if missing.

Keep it concise, accurate, and continuously updated.

Include:

- Project objective.
- Target users.
- Architecture.
- Database overview.
- Important folders and files.
- Current implementation status.
- Current milestone.
- Completed milestones.
- Technical decisions and reasons.
- Tests actually executed.
- Features actually verified.
- Pending tasks.
- Known bugs.
- Security considerations.
- Environment variable names only.
- Development commands.
- Test, lint, and build commands.
- Deployment considerations.
- Git branch.
- Latest verified commit and push status.

Never store:

- Passwords.
- API keys.
- Tokens.
- Database credentials.
- Private donor information.
- Any other secrets.

### New-session protocol

Whenever starting a new Claude Code session:

1. Read `context.md` first.
2. Inspect Git status and branch.
3. Inspect recent commits.
4. Read README and CHANGELOG as needed.
5. Compare documented progress with actual implementation.
6. Inspect only relevant source files.
7. Continue from the next incomplete task.

Do not unnecessarily reload the entire repository or summarize the entire previous conversation.

Use targeted searches and concise technical notes to conserve context-window tokens.

Trust the actual repository over outdated documentation.

Update `context.md` after every completed milestone.

## CHANGELOG.md — MANDATORY

Create a chronological changelog.

Record:

- Features added.
- Bugs fixed.
- Improvements.
- Important architectural changes.
- Documentation updates.
- Breaking changes.

Update it at the end of each completed milestone, before committing.

Never record incomplete or unverified work as completed.

---

# 11. ENVIRONMENT CONFIGURATION AND SECRET MANAGEMENT

Create `.env.example`.

Include all required environment variable names with blank or safe placeholder values.

Potential variables include:

- DATABASE_URL
- AUTH_SECRET
- INITIAL_ADMIN_EMAIL
- INITIAL_ADMIN_PASSWORD
- APP_TIMEZONE
- NODE_ENV

Use the variables actually required by the implementation.

Requirements:

- Never hardcode secrets.
- Never commit `.env`.
- Add `.env` and sensitive files to `.gitignore`.
- Never expose authentication secrets to frontend code.
- Never log passwords, session tokens, or sensitive personal information.
- Validate required environment variables during startup.
- Provide useful configuration errors.

If an existing environment file is present, do not overwrite it.

---

# 12. DEVELOPMENT MILESTONES

Develop this application incrementally.

Do not attempt to implement everything in one massive coding operation.

Each milestone must have a clear scope, acceptance criteria, tests, documentation updates, and a meaningful Git commit when ready.

## MILESTONE 1 — Foundation and Architecture

Implement:

- Repository inspection.
- Next.js application foundation.
- TypeScript configuration.
- Tailwind CSS.
- Prisma configuration.
- Initial database schema.
- Zod validation setup.
- Shared application layout.
- Design tokens.
- Navigation structure.
- README.md.
- context.md.
- CHANGELOG.md.
- `.env.example`.

Acceptance criteria:

- Application starts successfully.
- Database connects successfully.
- Initial migration works.
- Folder structure is clean.
- Basic layout is responsive.

## MILESTONE 2 — Authentication and Security Foundation

Implement:

- Admin login.
- Secure password hashing.
- Session management.
- Protected routes.
- Server-side authorization.
- Login rate limiting.
- Initial admin setup mechanism.
- Security headers where appropriate.
- Audit logging foundation.

Acceptance criteria:

- Valid credentials allow login.
- Invalid credentials are rejected.
- Unauthenticated users cannot access protected operations.
- Sessions expire appropriately.
- Passwords are never stored in plaintext.
- Sensitive API endpoints verify authorization independently.

## MILESTONE 3 — Donor Management

Implement:

- Donor registration.
- Donor editing.
- Donor profiles.
- Search and filters.
- Availability management.
- Public consent management.
- Eligibility calculation.
- Donation history display.

Acceptance criteria:

- Donor CRUD operations work.
- Server-side validation works.
- Eligibility is calculated correctly.
- Consent is explicit and revocable.
- Private information is not exposed publicly.

## MILESTONE 4 — Donation and Inventory

Implement:

- Donation registration.
- Inventory bag generation.
- Component tracking.
- Expiry management.
- Stock dashboard.
- Low-stock alerts.
- Near-expiry alerts.
- Expired inventory handling.

Acceptance criteria:

- Donations create valid inventory records.
- Inventory is linked to donation and donor records.
- Database transactions prevent partial operations.
- Inventory counts reflect actual records.
- Expired inventory cannot be issued.

## MILESTONE 5 — Blood Issuance

Implement:

- Issuance form.
- Patient and hospital details.
- Component selection.
- FEFO inventory allocation.
- Issuance history.
- Transaction reversal safeguards.

Acceptance criteria:

- Insufficient inventory is rejected.
- Expired units are excluded.
- Correct units are allocated.
- Concurrent requests cannot allocate the same unit twice.
- Issuance records remain historically traceable.

## MILESTONE 6 — Daily Reports and Analytics

Implement:

- Daily report page.
- Date selection.
- Opening and closing stock.
- Added vs issued summaries.
- 7-day and 30-day charts.
- CSV export.
- PDF export.

Acceptance criteria:

- Historical reports are accurate.
- Calculations match underlying records.
- Exports respect selected dates.
- Exported data is authorized and correctly formatted.

## MILESTONE 7 — Public Donor Finder

Implement:

- Public search interface.
- Blood group selection.
- Compatibility engine.
- City and area search.
- Browser geolocation.
- Distance calculation.
- Exact and compatible match ranking.
- Public donor result cards.
- Phone links.
- WhatsApp links.
- Consent enforcement.
- Search rate limiting.

Acceptance criteria:

- Exact matches appear first.
- Compatible groups are correctly ranked.
- Ineligible donors are excluded.
- Unavailable donors are excluded.
- Non-consenting donors are excluded.
- Withdrawn consent is immediately respected.
- Public searches cannot reveal private donor information.
- Geolocation denial does not break manual search.
- Rate limiting is enforced server-side.
- The mobile experience is usable.

## MILESTONE 8 — Dashboard and Operational Polish

Implement:

- Complete administrative dashboard.
- Summary cards.
- Inventory distribution chart.
- Donation trends.
- Issuance trends.
- Recent activity.
- Settings page.
- Responsive refinements.
- Loading, empty, success, and error states.

Acceptance criteria:

- Dashboard data comes from actual database records.
- Counts are accurate.
- Settings work.
- Activity history is traceable.
- Layout works across desktop, tablet, and mobile.

## MILESTONE 9 — Final QA, Security Review, and Documentation

Perform:

- Full application testing.
- Critical workflow testing.
- Regression testing.
- TypeScript checks.
- ESLint.
- Production build.
- Database migration verification.
- Seed verification.
- API authorization review.
- Privacy and consent review.
- Inventory transaction review.
- Dependency security review.
- UI responsiveness review.

Fix all in-scope issues.

Update:

- README.md.
- context.md.
- CHANGELOG.md.
- `.env.example`.

Do not claim features are verified if they were not actually tested.

---

# 13. TESTING STRATEGY

Use practical automated tests.

Prioritize business-critical functionality.

### Donor tests

- Valid donor registration.
- Invalid blood group rejection.
- Invalid phone number handling.
- Eligibility within 90 days.
- Eligibility at the 90-day boundary.
- Availability filtering.
- Consent enforcement.
- Consent withdrawal.

### Compatibility tests

Test all eight blood groups.

Verify:

- Exact matches.
- Compatible groups.
- Incompatible groups.
- Exact match priority.
- Correct recipient-perspective interpretation.
- Red-cell compatibility restrictions.

### Inventory tests

- Donation creates inventory.
- Unique bag IDs.
- Correct inventory status.
- Expiry handling.
- Low-stock calculations.
- Near-expiry calculations.
- No expired issuance.

### Issuance tests

- Successful issuance.
- Insufficient stock rejection.
- FEFO allocation.
- Duplicate submission prevention.
- Concurrent issuance safety.
- Issuance reversal integrity.

### Reporting tests

- Daily additions.
- Daily usage.
- Net change.
- Opening stock.
- Closing stock.
- Historical accuracy.
- CSV output.
- PDF generation.

### Authentication tests

- Valid login.
- Invalid login.
- Unauthorized access.
- Session expiration.
- Logout.
- Rate limiting.

### Public search tests

- Manual location search.
- Geolocation search.
- Geolocation permission denial.
- Donor eligibility filtering.
- Consent filtering.
- Contact information privacy.
- Result limits.
- Rate limiting.

### Testing tools

Use:

- Vitest for unit tests.
- Integration tests for database operations and API workflows.
- Playwright or an appropriate E2E framework for critical browser workflows where the environment supports it.

Do not introduce unnecessary testing dependencies.

Record the actual results.

---

# 14. SECURITY AND PRIVACY REQUIREMENTS

This application handles sensitive personal information and potentially important healthcare-related operational records.

Security must be considered from the beginning.

Review and implement appropriate protection against:

1. Unauthorized access.
2. Broken access control.
3. SQL injection.
4. Cross-site scripting.
5. Cross-site request forgery.
6. Session theft.
7. Password attacks.
8. API abuse.
9. Automated donor enumeration.
10. Sensitive data exposure.
11. Insecure direct object references.
12. Malicious input.
13. Dependency vulnerabilities.
14. Information leakage through logs and errors.

### Additional privacy controls

- Enforce data minimization.
- Separate public donor data from administrative donor data.
- Store consent timestamps.
- Support consent withdrawal.
- Restrict medical notes to authorized staff.
- Restrict full addresses.
- Avoid publicly exposing exact coordinates.
- Avoid collecting unnecessary patient information.
- Define retention and deletion policies.
- Preserve legitimate historical transaction records.
- Document backup and recovery considerations.

### Healthcare limitation

This application is an administrative and donor-discovery tool.

Do not present it as a clinically validated transfusion decision system.

Do not automate clinical approval, crossmatching, diagnosis, or medical eligibility determinations.

Clearly document that qualified medical personnel remain responsible for donor screening and transfusion decisions.

Before real-world deployment, identify the applicable local blood-bank licensing, privacy, medical, and operational requirements that need verification.

---

# 15. GIT AND GITHUB WORKFLOW

Git commits must be made milestone by milestone.

Before the first commit:

1. Check the effective Git author name.
2. Check the effective Git author email.
3. Confirm that the configured identity is mine.
4. If identity is missing or incorrect, stop and ask me.
5. Never replace my identity with an AI or bot identity.
6. Never modify global Git configuration without approval.

### Milestone commit workflow

At the end of every completed milestone:

1. Run relevant tests.
2. Run lint and type checks where applicable.
3. Inspect changed files.
4. Review the Git diff.
5. Check for accidental deletions.
6. Check for secrets and private information.
7. Update `context.md`.
8. Update `CHANGELOG.md`.
9. Stage only intended files.
10. Create a focused commit.
11. Push to the existing GitHub remote when safe and authorized.

Use meaningful commit messages, for example:

- `feat: establish application foundation`
- `feat: implement secure admin authentication`
- `feat: add donor management`
- `feat: implement blood inventory management`
- `feat: add donation and issuance workflows`
- `feat: implement daily reporting`
- `feat: add public donor discovery`
- `feat: complete administrative dashboard`
- `test: add application verification suite`
- `docs: finalize project documentation`

These are examples, not mandatory messages. Match each commit to the actual changes.

### Git restrictions

Never:

- Force-push.
- Rewrite history.
- Overwrite remote history.
- Delete user changes.
- Change the existing remote.
- Create another repository.
- Commit real secrets.
- Claim a push succeeded when it failed.

If pushing fails, explain the reason and provide the next step.

Do not commit an incomplete milestone simply to satisfy the schedule.

---

# 16. FREE-FIRST DEPLOYMENT AND COST CONSIDERATIONS

Prefer a development setup that works locally without paid services.

Potential future deployment considerations:

- Application hosting.
- PostgreSQL hosting if SQLite limitations become relevant.
- Persistent database storage.
- Backups.
- HTTPS.
- Domain name.
- Monitoring.
- Email or SMS services if introduced later.

Do not select a paid service without explaining:

1. Why it is needed.
2. Expected cost or pricing model if known.
3. Available free alternatives.
4. Whether the application can operate without it.

For the initial version:

- No paid geolocation API.
- No paid map API.
- No paid SMS service.
- No paid WhatsApp API.
- No paid email API.
- No paid AI service.

Use browser-native capabilities and direct contact links where appropriate.

Clearly document deployment constraints, especially SQLite persistence and backup requirements.

---

# 17. IMPLEMENTATION RULES

Follow these rules throughout development.

### Code quality

- Use strict TypeScript.
- Avoid `any` unless justified.
- Use reusable components.
- Keep business logic modular.
- Separate database access from UI code.
- Use Zod for server-side validation.
- Validate all untrusted input.
- Avoid duplicated business rules.
- Handle errors consistently.
- Use appropriate database indexes.
- Avoid unnecessary abstractions.

### Performance

- Use server-side pagination.
- Avoid unnecessary database queries.
- Use appropriate caching only where safe.
- Do not cache sensitive donor information publicly.
- Optimize dashboard queries.
- Keep public search results limited.
- Avoid unnecessarily large client-side bundles.

### UX

- Use confirmation dialogs for destructive operations.
- Provide clear feedback after successful operations.
- Preserve form input when appropriate after validation errors.
- Make tables usable on mobile.
- Avoid excessive animations.
- Ensure buttons and links perform their advertised actions.

### Accuracy

- Do not use fake database data in production screens.
- Do not hardcode dashboard totals.
- Do not fabricate distances.
- Do not fabricate inventory.
- Do not claim successful exports unless files are generated.
- Do not mark features complete before verification.

---

# 18. FINAL ACCEPTANCE CRITERIA

The application will be considered ready for initial deployment only when the following conditions are satisfied.

## Administrative functionality

- Admin can log in securely.
- Admin can manage donors.
- Admin can view donation histories.
- Admin can record donations.
- Donations create inventory correctly.
- Admin can view and manage blood inventory.
- Admin can issue blood.
- Issuance uses FEFO allocation.
- Insufficient stock is handled correctly.
- Expired units cannot be issued.
- Daily reports calculate accurately.
- CSV and PDF exports work.
- Dashboard displays real database data.
- Settings are functional.
- Important operations are audited.

## Public functionality

- Public users can access donor search without login.
- Search supports all eight blood groups.
- Exact matches appear first.
- Compatible matches follow correctly.
- Location search works.
- Geolocation works when permission is granted.
- Manual search works when geolocation is denied.
- Donor availability is respected.
- Eligibility rules are respected.
- Public consent is enforced.
- Consent withdrawal is respected.
- Contact links work.
- Private donor information remains protected.
- Search abuse protection works.

## Engineering quality

- Database schema is consistent.
- Migrations work.
- Seed script works.
- TypeScript checks pass.
- Lint passes.
- Production build passes.
- Important automated tests pass.
- Critical workflows have been tested.
- README is accurate.
- context.md is updated.
- CHANGELOG.md is updated.
- `.env.example` exists.
- No real secrets are committed.
- Security review is documented.
- Known limitations are documented.

## UI quality

- Interface is professional.
- Desktop layout works.
- Tablet layout works.
- Mobile layout works.
- Public donor search is easy to use.
- Forms have validation.
- Loading, empty, error, and success states exist.
- No obvious layout defects remain in the screens actually inspected.

---

# 19. FINAL DELIVERY REPORT

When implementation is complete, provide a factual report containing:

### Project summary
What the application does and who it serves.

### Implemented features
List features that are actually implemented.

### Architecture
Explain:
- Frontend.
- Backend.
- Database.
- Authentication.
- Main modules.
- Important data relationships.

### Important files
Explain the main folders and their responsibilities.

### Setup instructions
Provide exact commands for:

- Installing dependencies.
- Configuring environment variables.
- Running migrations.
- Seeding the database.
- Starting the application.
- Running tests.
- Running lint.
- Running type checks.
- Building for production.

### Verification report

Show actual results for:

- Unit tests.
- Integration tests.
- E2E tests, if executed.
- Lint.
- TypeScript.
- Production build.
- Database migrations.
- Seed script.
- Security review.
- Responsive UI inspection.

Clearly identify tests that could not be executed.

### GitHub report

Include:

- Completed milestones.
- Commit messages.
- Commit hashes.
- Push status.
- Current branch.
- Current Git status.

### Remaining work

Identify:

- Known bugs.
- Unfinished features.
- Deployment requirements.
- Security limitations.
- Outstanding configuration.
- Actions requiring my involvement.

Never exaggerate project completion.

---

# 20. EXECUTION INSTRUCTIONS

Start by inspecting the existing repository and presenting the short implementation plan.

Then proceed milestone by milestone.

Do not stop after creating a plan or a basic UI.

Build the actual working application, connect the database, implement the business logic, test the workflows, and refine the interface.

Do not create placeholder buttons or nonfunctional pages to make the project appear complete.

Prioritize functional correctness over decorative complexity.

When a milestone is complete, summarize the changes and verification results before moving forward.

If a significant issue requires my decision, ask one focused question and explain its impact.

Otherwise, proceed independently using the requirements and sensible documented assumptions.

Maintain `context.md` and `CHANGELOG.md` throughout development.

At the end, provide the complete delivery report.

**IMPORTANT FINAL INSTRUCTION:**

After the implementation and final report, tell me clearly that the project is ready for my review and wait for my explicit completion signal.

Do not prepare a LinkedIn post or interview-preparation PDF yet.

Only when I explicitly write:

`DONE — GO TO LINKEDIN`

should you prepare:

1. A professional LinkedIn project announcement based on the actual implementation.
2. A one-page downloadable PDF containing the project's architecture, important technical decisions, workflows, security controls, testing results, and technical interview preparation.

Until that exact approval is provided, focus exclusively on building, testing, documenting, and delivering the Blood Bank Management System.
