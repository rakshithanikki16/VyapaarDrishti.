# VyapaarDrishti
[![Live Demo](https://img.shields.io/badge/Live-Demo-brightgreen?style=for-the-badge)](https://vyapaardrishti.onrender.com)
[![CI Status](https://github.com/rakshithanikki16/VyapaarDrishti./actions/workflows/ci.yml/badge.svg)](https://github.com/rakshithanikki16/VyapaarDrishti./actions)

**Hyperlocal business advisory and community demand discovery**

VyapaarDrishti is a hackathon prototype designed to help aspiring and existing micro-entrepreneurs explore business ideas, estimate startup costs and identify local opportunities. It connects an entrepreneur portal with a public portal where residents can report unmet needs and express support for potential businesses or services.

## What it demonstrates

### Entrepreneur Portal

- Entrepreneur registration, business profiling, skills and requirements collection.
- Startup cost estimates for small, medium and large operations, accounting for assets already owned.
- Simulated capital verification, scale recommendations and funding-gap calculations.
- Rule-based business feasibility scoring, illustrative competitor mapping and alternative business suggestions.
- Business dashboard with financial transaction tracking, CSV import, charts, SWOT analysis, scheme recommendations and growth insights.

### Public Portal

- Report missing businesses, services, facilities and infrastructure needs.
- Detect potentially duplicate reports using text similarity.
- Explore requests by locality and category, vote and share community insights.
- Convert community feedback into demand signals for entrepreneurs.

### Admin / Moderation

- Review public needs, update statuses, merge duplicate requests and moderate insights.

## Technology stack

| Layer | Technology |
| --- | --- |
| Backend | Node.js, Express |
| Frontend | HTML, CSS, vanilla JavaScript |
| Data storage | Local JSON datastore |
| Charts | Chart.js |
| Maps | Leaflet and OpenStreetMap tiles |
| File handling | Multer |
| Recommendation logic | Weighted scoring, configurable rules, seeded pseudo-random demo data |

## Run the demo locally

**Prerequisites:** Node.js 18 or newer and npm. An internet connection is needed for dependency installation and for external chart/map assets.

1. Extract or clone the repository and open the project folder in VS Code.
2. In its terminal (the folder containing `package.json`), run:

   ```bash
   npm ci
   npm run seed
   npm start
   ```

3. Open <http://localhost:3000> in your browser.

Choose **Open Demo Entrepreneur Dashboard** for the prebuilt Sunrise Bakery demo (Business ID `VDR-BKR-HYD-000124`), or use the Public Portal to explore synthetic community requests from Hyderabad. The admin screen is at <http://localhost:3000/admin.html>.

The seed command creates `data/db.json` with synthetic records. It is not part of the repository. Running `npm run seed` or clicking **Reset demo** replaces all local prototype records with the seed data. Only reset when you are happy to lose the current local demo records. Press Ctrl+C in the terminal to stop the server.

For a demo on another local port, set the `PORT` environment variable before starting. Use only synthetic data while exploring the application.

## How the prototype works

- **Feasibility:** A weighted 0–100 score combines demand (30%), competition (20%), infrastructure (20%), financial capability (20%) and inverse risk (10%). The rule-based model marks scores of 60 or above as feasible.
- **Community demand:** A separate score combines votes, reported frequency, duplicate reports, recency and travel distance. It is an input to the feasibility model, not a guarantee of demand or business success.
- **Duplicate detection:** Keyword overlap (Jaccard similarity) compares reports within relevant localities/cities and categories.
- **Repeatable simulations:** Competitor examples and base demand are generated using seeded pseudo-random values. Startup cost bands and scheme matching rules are configurable in JSON.

## Project structure

```text
vyapaardrishti/
├── data/
│   ├── costDatabase.json    # Configurable startup cost bands
│   ├── db.js                # JSON datastore helper
│   ├── schemes.json         # Illustrative scheme eligibility rules
│   └── seed.js              # Synthetic demo data generator
├── lib/
│   ├── scoring.js           # Cost, feasibility and demand scoring
│   ├── schemes.js           # Rule-based scheme recommendations
│   └── util.js              # Shared helper functions
├── public/
│   ├── index.html           # Landing page
│   ├── entrepreneur.html    # Entrepreneur portal
│   ├── community.html       # Public portal
│   ├── admin.html           # Moderation interface
│   ├── css/                 # Shared styling
│   └── js/                  # Frontend logic
├── server.js                # Express server and REST API routes
├── package.json
├── package-lock.json
└── .gitignore
```

## Prototype limitations and data privacy

This is a demonstration of the concept, not a production financial advisory service.

- Capital document processing, financial verification, competitors and scheme integrations are simulated; no real OCR, machine learning model, banking API or live government scheme database is used.
- Scheme eligibility and financial estimates are illustrative, not official or professional advice. Current rules must be confirmed through the linked official sources.
- Portal demo sessions use browser local storage, and API/admin routes are not protected by production authentication or authorization. Do not expose this server to the public internet or enter real personal, financial or sensitive information.
- The synthetic data generator uses demo identities, placeholder phone numbers and locality examples. The generated datastore and uploaded records must stay local and out of version control.
- This was a hackathon prototype. Future work could include secure authentication, a production database, verified open datasets, approved financial integrations, input validation and broader accessibility testing.
## Application Screenshots

### 1. Home Page
![Home Page](screenshots/homepage.png)

### 2. Entrepreneur Dashboard
![Entrepreneur Dashboard](screenshots/entrepreneur.png)

### 3. Business Feasibility Analysis
![Business Feasibility Analysis](screenshots/feasibility.png)

### 4. Startup Cost Estimation
![Startup Cost Estimation](screenshots/cost-estimation.png)

### 5. Community Portal
![Community Portal](screenshots/community.png)

### 6. Government Scheme Matching
![Government Scheme Matching](screenshots/schemes.png)

### 7. Admin Dashboard
![Admin Dashboard](screenshots/admin.png)


