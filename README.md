# OChat Live

A modern, mobile-first social & live-room web application built with **Next.js (App Router)**, **React 19**, **Tailwind CSS v4**, and **TypeScript**.

## Features

- **Mobile-First App Shell**: Full-bleed native mobile layout on small screens (`< 768px`) with a centered mobile preview frame on desktop (`>= 768px`) and fixed bottom navigation (`Home`, `Room`, `Chat`, `Profile`).
- **Live Home Stage**:
  - **30-Second Pinned Super Chats**: Top 3 Super Chat slots with live SVG countdown rings, pop-in animations, and automatic queue rotation.
  - **Interactive Global Chat**: Sharp-edged frosted glassmorphism chat with live simulated messages, user message input, collapse/expand toggle, and 4-second pinned Super Chat banners.
  - **Floating Live Presence**: Smooth rising dummy user avatars and ambient hearts over an atmospheric layered SVG sky.
  - **Sticky Gamified Search & Heart Burst**: Smooth sticky search bar with a 3D jewel Gift button and a multi-tier combo Heart Burst button that triggers escalating particle fountains and a full-screen reactive background aura.
- **Games, Stories & Feed**:
  - Horizontal **Hot right now** games strip (`Quick Ludo`, `Chess`, `Fruit ninja`), **Blind Date**, gamified neon **Voice chat**, and diagonally slashed **Truth or Dare**.
  - **Stories** row with portrait images and a tap-to-view story modal.
  - **The Feed** with `For you` / `Following` tabs, interactive polls with live vote percentages, text posts, and tilted live stream cards.
- **Rooms Hub**:
  - User ID header, category tabs (`Room`, `Live`, `Alien`, `Rank`), reusable search pill, and reusable **Hot games right now** strip.
  - Auto-advancing swipeable **Event & Poster Carousel** (`Room Security & Regulation`, `Midnight Blind Date`, `Star Host Festival`, `Weekend Gift Royale`).
  - Gamified 3D arcade **Popular Room** cards (`Official chat room`, `Game party room`, `Blind date room`) with searchable Room IDs (`20000+`), animated audio equalizers, and host crowns.

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **UI & Styling**: React 19, Tailwind CSS v4, Lucide React, Framer Motion
- **Language**: TypeScript

## Project Structure

```text
├── app/
│   ├── dashboard/          # Dashboard layout, Home, Rooms, Chat, Profile routes
│   ├── globals.css         # Theme tokens, custom gradients & animations
│   ├── layout.tsx          # Root layout, fonts & viewport metadata
│   └── page.tsx            # Marketing landing page
├── components/
│   └── ochat/
│       └── dashboard/
│           ├── home/       # Live stage, Super Chat dock, Heart burst, Stories, Feed
│           ├── rooms/      # Rooms header, Event carousel, Popular room list
│           └── shared/     # Reusable SearchPill & HotGamesStrip
├── Data/                   # Centralized dummy data (home, rooms, dashboard)
└── public/
    └── images/             # Stories, event posters, Blind Date & stage assets
```

## Getting Started

1. **Install dependencies**:
   ```bash
   pnpm install
   ```

2. **Run the development server**:
   ```bash
   pnpm dev
   ```

3. Open [http://localhost:3000](http://localhost:3000) (or [http://localhost:3000/dashboard](http://localhost:3000/dashboard)) in your browser.

## Scripts

- `pnpm dev` — Start the Next.js development server
- `pnpm build` — Build for production
- `pnpm start` — Start the production server
