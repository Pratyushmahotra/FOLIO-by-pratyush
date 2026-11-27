# Folio

**Folio** is a calm, visually curated long-form writing and research publishing platform—combining the seriousness of an academic monograph archive with the airy masonry curation of Pinterest.

## Features Implemented

- **Pinterest-Calm Masonry Library:** Warm alabaster/linen palette, serif headings and body typography (`Newsreader`), clean sans-serif UI (`Plus Jakarta Sans`), subtle Framer Motion transitions, Light/Sepia/Dark reading modes, and responsive masonry pin grids.
- **Topic-Based Cover Visual Studio:** Four cover modes—custom image upload, Unsplash/Pexels free-licence photo search (with offline curated fallback and automatic photographer attribution), Lucide Icon + library palette studio, and AI keyword-driven auto-cover generation—with mandatory accessible alt text.
- **Email & Phone OTP Auth:** One-time 6-digit codes hashed with SHA-256 + pepper, sliding-window rate limiting, HTTP-only `SameSite=Lax` JWT cookies, CSRF origin verification, full profile editor, JSON data export, and account deletion.
- **Rich-Text Editor & Document Upload Pipeline:** Tiptap editor (headings, lists, quotes, code, tables, links, autosave drafts, validated External Sources) plus background document conversion supporting PDF, DOCX, DOC, ODT, TXT, RTF, PPTX, MD, HTML, and EPUB with magic-byte checks, malware heuristics, and strict HTML XSS sanitization.
- **Social Graph, Boards & Discovery:** Follow users, subjects, and boards; Following, Trending, and Quiet Picks feeds; Public & Private boards; Suggested scholars; Search filters; and live Socket.IO notifications.
- **Liberal Yet Safe Realtime Chat:** Socket.IO 1:1 DMs, Study/Lab groups, and open Topic Reading Circles; Message Request inbox for non-followers; shared article cards; reactions; block/mute/report controls; link scanning; and profanity/harassment filtering.
- **Verification & Credit Points:** Researcher verification workflow (institutional email, ORCID, Google Scholar, LinkedIn, credential upload), Reviewer/Moderator/Admin panel (`/admin`), and single-file configurable scoring (`src/lib/points/config.ts`) with anti-gaming guards.
- **Protected Research Downloads (Personal Study):** Terms acceptance gate, 60-second HMAC-signed download URLs tied to the user, hourly rate limits, `DownloadLog` auditing, and `pdf-lib` per-user diagonal & footer watermarks.
  > **Honest security note:** Once a file is downloaded to a reader's device, no web application can technically prevent offline copying or re-sharing. Per-user watermarks, terms acceptance, short-lived signed URLs, and audit logging act as strong deterrents and attribution traces rather than unbreakable DRM.
- **Pluggable AI Integration:** Supports Gemini (`GEMINI_API_KEY`), Anthropic Claude (`ANTHROPIC_API_KEY`), or a deterministic local extractive fallback (`AI_PROVIDER=mock`) for 2–3 line article gists, tag/cover suggestions, and **"Ask about this paper"** Q&A.

## Architecture

- **Web & API:** Next.js App Router + TypeScript + Tailwind CSS + Framer Motion
- **Realtime & Server:** Custom `src/server.ts` hosting Next.js + Socket.IO on port `3000`
- **Database:** PostgreSQL + Prisma ORM (`prisma/schema.prisma`)
- **Storage:** `StorageProvider` (`STORAGE_DRIVER=local` with HMAC signed tokens or `STORAGE_DRIVER=s3`)

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   Copy `.env.example` to `.env` (already configured for local PostgreSQL and mock/dev fallbacks).
3. **Start PostgreSQL:**
   - Using Docker: `docker compose up -d`
   - Or using the included local binary launcher (no Docker required): `npm run db:local`
4. **Push schema & seed sample articles:**
   ```bash
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
5. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Adding AI, Image, Storage & Messaging API Keys

Edit `.env`:
- **Gemini AI:** Set `AI_PROVIDER="gemini"` and `GEMINI_API_KEY="..."`.
- **Claude AI:** Set `AI_PROVIDER="anthropic"` and `ANTHROPIC_API_KEY="..."`.
- **Unsplash / Pexels:** Set `UNSPLASH_ACCESS_KEY="..."` and/or `PEXELS_API_KEY="..."`.
- **S3 Storage:** Set `STORAGE_DRIVER="s3"`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
- **Email / SMS OTP:** Configure `SMTP_*` or `TWILIO_*` (when unset and `DEV_ECHO_OTP="true"`, OTP codes display in the login helper and server logs).
- **Optional Binary Converters:** Install LibreOffice (`soffice`) and/or `pandoc` and set `LIBREOFFICE_PATH` / `PANDOC_PATH` for higher-fidelity legacy `.doc` / `.pptx` / `.odt` layout conversion.

## Testing

```bash
npm run typecheck
npm test
npm run test:e2e
```

## Future Improvements

- Background worker separation with Redis/BullMQ for multi-instance horizontal scaling
- PostgreSQL `pgvector` embeddings for semantic "related papers" and hybrid full-text search
- Inline paragraph annotations & BibTeX/RIS citation export
- Scheduled ClamAV daemon integration for deep archive scanning
