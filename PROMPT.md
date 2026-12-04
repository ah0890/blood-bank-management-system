Build a complete, production-ready **Blood Bank Management System** web app in this repository.

## Goal
A blood bank needs one system to manage donors, track blood inventory, see daily usage, and help patients quickly find nearby donors of the blood type they need.

## Tech stack (use unless there is a strong reason not to)
- Frontend: Next.js (App Router) + TypeScript + Tailwind CSS
- Backend: Next.js API routes (or server actions)
- Database: SQLite with Prisma ORM (easy to switch to PostgreSQL later)
- Auth: simple admin login for blood bank staff (email + password, hashed)
- Charts: Recharts

## User roles
1. **Admin / Staff** (login required) – manages donors, inventory, donations and usage.
2. **Public user / Patient attendant** (no login) – searches for donors by blood type and area.

## Features

### 1. Donor management
- Add, edit, view, delete and search donors.
- Fields: full name, blood type (A+, A-, B+, B-, AB+, AB-, O+, O-), gender, date of birth, phone number, WhatsApp number, email (optional), city, area/locality, full address, latitude/longitude (optional), last donation date, total donations, medical notes, "available to donate" toggle.
- Show full donation history for each donor.
- Auto-mark a donor as "not eligible" if the last donation was less than 90 days ago.

### 2. Blood inventory
- Track units in stock for each of the 8 blood types.
- Each unit/bag has: bag ID, blood type, component (whole blood, plasma, platelets, RBC), donor (link), collection date, expiry date, status (available / used / expired / discarded).
- Dashboard cards showing current stock for every blood type, with low-stock warnings (configurable threshold) and near-expiry alerts.

### 3. Donations (blood added)
- Record a new donation: pick donor, blood type, units, date. This adds units to inventory and updates the donor's last donation date.

### 4. Usage (blood issued)
- Record blood issued to a patient: patient name, hospital, blood type, units, date, purpose, issued by. This removes units from inventory (oldest units first – FIFO by expiry).

### 5. Daily report
- A "Daily Report" page where staff pick a date (default: today) and see:
  - Units **added** that day, per blood type
  - Units **used** that day, per blood type
  - Net change and closing stock
- Charts for the last 7 / 30 days (added vs used).
- Export the report as CSV/PDF.

### 6. Find a Donor (public page – key feature)
- Public page where a patient or attendant selects:
  - Required blood type
  - Their city / area (dropdown + free text), or "Use my location" (browser geolocation)
- The system shows matching donors who:
  - have the required blood type **or a compatible type** (show exact matches first, then compatible ones, using standard red-cell compatibility rules),
  - are in or near that area (sort by distance when coordinates exist, otherwise by same area → same city),
  - are marked available and are eligible (90-day rule).
- For each donor show: name, blood type, area, distance (if known), **phone number** with a "Call" button (`tel:` link), and **WhatsApp number** with a "Chat on WhatsApp" button (`https://wa.me/<number>?text=...` with a pre-filled polite request message).
- Add basic abuse protection: rate-limit searches and show only a limited number of results per search.
- Donors must give consent to show their contact numbers publicly (checkbox on the donor form); only consenting donors appear in search.

### 7. Admin dashboard
- Summary: total donors, total units in stock, units added today, units used today, low-stock types, near-expiry units.
- Recent activity list.

## Quality requirements
- Clean, responsive, mobile-friendly UI (attendants will mostly use phones).
- Form validation on client and server (use Zod).
- Seed script with realistic sample data (at least 50 donors across several areas, sample inventory and 30 days of donation/usage history).
- Clear folder structure, typed code, and reusable components.
- README with setup steps (`npm install`, Prisma migrate, seed, `npm run dev`), feature list and screenshots placeholders.
- `.env.example` file; never commit real secrets.

## Steps
1. Plan the database schema and folder structure, and show me the plan briefly.
2. Build the project step by step, running it and fixing errors as you go.
3. Run lint and a build at the end to make sure everything works.
4. Commit the work with clear commit messages and push to this GitHub repo.
