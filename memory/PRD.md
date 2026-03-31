# Gujarat Intelligence Engine - PRD

## Original Problem Statement
Production-grade Industrial Intelligence & Real Estate Demand Prediction Engine for Gujarat, India. Crawls IndexTB (indextb.com) for warehouse/industrial MoU signals, processes WhatsApp business group messages for residential property leads, classifies leads as Hot/Warm/Cold, with dedicated tool pages for each data source.

## Architecture
- **Frontend**: React 19 + Tailwind CSS + Shadcn UI
- **Backend**: FastAPI + MongoDB (Motor async) + Background tasks (asyncio)
- **AI**: Claude Sonnet 4.6 via emergentintegrations (EMERGENT_LLM_KEY)
- **Auth**: JWT (cookie + Bearer header), single admin user
- **Integrations**: WhatsApp Business Cloud API (webhook + broadcast)
- **Crawler**: Full-site web scraper with deduplication (content hash + URL tracking)

## User Personas
- **Primary**: Manthan Gohel - Real estate businessman, warehouse leasing + residential property sales in Gujarat

## Core Requirements (Static)
1. IndexTB full-site crawler with AI lead extraction
2. WhatsApp Business API integration (webhook receive + broadcast + manual input)
3. Lead classification: Hot/Warm/Cold with scoring
4. Dedicated pages per tool (IndexTB Engine, WhatsApp Engine)
5. API integration management (paste credentials in-tool)
6. Deduplication (don't re-process crawled content)
7. Timeline-based message scanning
8. Group broadcast messaging

## What's Been Implemented (March 31, 2026)
- [x] Full auth system (JWT, admin seeding, password change)
- [x] **Dashboard** - Overview metrics, engine cards, lead pipeline, activity feed
- [x] **IndexTB Engine** - Full site crawl (background async), dedup by content hash, priority pages, quick URL scan, crawled pages list
- [x] **WhatsApp Engine** - Auto-scan via webhook, timeline selector, broadcast to numbers, manual input fallback
- [x] **Integrations** - WhatsApp Business API config (phone ID, token, verify token), webhook URL display
- [x] **Leads** - CRUD with Hot/Warm/Cold tabs, detail sheet, contact form, expire toggle
- [x] **Settings** - Profile info, password change
- [x] Claude Sonnet 4.6 with domain-specific prompts (INDEXTB_PROMPT, WHATSAPP_PROMPT)
- [x] 17 API endpoints, all tested and working

## Prioritized Backlog
### P1 - Next
- Scheduled auto-crawl (cron-like: every Wednesday for MoU drops)
- Lead export (CSV/Excel)
- WhatsApp group management (list groups, send to specific groups)
- Advanced lead filtering (location, industry, date range, investment amount)

### P2 - Future
- Email notifications for Hot leads
- Lead analytics & trends dashboard
- Multi-user support with roles
- CRM push (Gmail/Sheets integration)
- PDF document processing from IndexTB
- NER layer for company name extraction
