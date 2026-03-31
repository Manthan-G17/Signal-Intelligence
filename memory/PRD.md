# Real Estate Signal Intelligence - PRD

## Original Problem Statement
Production-grade Real Estate Signal Intelligence platform for Gujarat, India. Crawls IndexTB for warehouse/industrial MoU signals, processes WhatsApp business group messages for property leads, classifies leads as Hot/Warm/Cold. Dedicated tool pages per data source with API integration management.

## Architecture
- Frontend: React 19 + Tailwind CSS + Shadcn UI
- Backend: FastAPI + MongoDB (Motor async) + Background tasks (asyncio)
- AI: Claude Sonnet 4.6 via emergentintegrations
- Auth: JWT (cookie + Bearer header), single admin
- Integrations: WhatsApp Business Cloud API (webhook + group messaging + media)
- Crawler: Full-site web scraper with content hash deduplication

## What's Been Implemented (March 31, 2026)

### Iteration 1 - MVP
- Auth, Dashboard, Scanner, Leads, Settings

### Iteration 2 - Rearchitecture
- Dedicated IndexTB Engine (full site crawl, dedup, background async)
- Dedicated WhatsApp Engine (webhook, scan, manual input)
- Integrations page (paste API credentials)
- 17 endpoints

### Iteration 3 - Group Messaging + Polish
- Replaced broadcast with Group Message (send to 23-30+ groups from one spot)
- File/media attachment (PNG, JPG, PDF, DOC) in group messages
- Group CRUD (add/remove/select all)
- Service Window info (24h free DM replies)
- Branding: "Real Estate Signal Intelligence"
- Billing in INR (rupees)
- All em dashes removed
- 21 API endpoints, all tested 100%

## Prioritized Backlog
### P1
- Wednesday auto-crawl scheduler for IndexTB MoU drops
- Lead export (CSV/Excel)
- WhatsApp group auto-discovery via WhatsApp Web API
- Advanced lead filtering (location, industry, investment amount)

### P2
- Email/WhatsApp notifications for Hot leads
- Lead analytics dashboard with trends
- NER layer for company name extraction from PDFs
- CRM push (Gmail/Sheets)
