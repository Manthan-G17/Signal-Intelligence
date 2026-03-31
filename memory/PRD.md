# Gujarat Intelligence Engine - PRD

## Original Problem Statement
Industrial Intelligence & Real Estate Demand Prediction Engine for Gujarat, India. Extracts high-value business signals from IndexTB web crawling and WhatsApp business group messages, classifying leads as Hot/Warm/Cold for warehouse lease and residential property opportunities.

## Architecture
- **Frontend**: React 19 + Tailwind CSS + Shadcn UI (CRA)
- **Backend**: FastAPI + MongoDB (Motor async)
- **AI**: Claude Sonnet 4.6 via emergentintegrations (EMERGENT_LLM_KEY)
- **Auth**: JWT (cookie + Bearer header), single admin user

## User Personas
- **Primary**: Manthan Gohel - Real estate business owner providing warehouse lease services and residential property sales in Gujarat
- **Use Case**: Scan IndexTB pages and WhatsApp messages to find warehouse lease demand and residential property seekers

## Core Requirements
1. Login with email/password (gohel.manthan@elevaite.in)
2. Dashboard with scan metrics, billing estimate, activity log
3. Scan engine: IndexTB URL crawling + WhatsApp message processing
4. AI-powered lead extraction with structured JSON output
5. Lead classification: Hot/Warm/Cold based on scores
6. Leads list with filters, detail sheet, contact form for WhatsApp leads
7. Expired opportunity filtering
8. Settings page with password change

## What's Been Implemented (March 31, 2026)
- [x] Full auth system (JWT, admin seeding, password change)
- [x] Dashboard with 4 metrics + scan engine + activity log
- [x] IndexTB URL crawler (httpx + BeautifulSoup)
- [x] WhatsApp text analyzer
- [x] Claude Sonnet 4.6 AI integration for lead extraction
- [x] Lead CRUD with Hot/Warm/Cold classification
- [x] Lead detail sheet with contact form
- [x] Settings page
- [x] Clean minimalist UI (white bg, Manrope + Inter fonts, 1px borders)

## Prioritized Backlog
### P0 - Done
- All core features implemented

### P1 - Next
- Bulk WhatsApp message processing (multi-message scan)
- Lead export (CSV/Excel)
- Advanced filtering (by location, industry, date range)

### P2 - Future
- Automated periodic IndexTB crawling (scheduler)
- WhatsApp Business API integration (auto-receive messages)
- Lead analytics & trends dashboard
- Multi-user support with roles
- Email notifications for Hot leads
