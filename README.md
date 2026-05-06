# SafeTube Guardian 🛡️

**SafeTube Guardian** is a professional-grade parental control application designed to curate and filter YouTube content for children using real-time AI analysis.

This is my first **"Vibe Coding"** project, built using natural language instructions and Google's Gemini AI to solve a real-world parenting challenge.

## 🌟 The Motivation
As a parent, I was concerned about the unpredictable nature of YouTube's recommendation algorithm. Even "kid-friendly" categories can sometimes surface content that doesn't align with our family values or educational goals. 

I built this app to:
- Take back control over what digital content my son consumes.
- Use cutting-edge AI to act as a "digital gatekeeper."
- Experience the power of AI-assisted development (vibe coding) to build a functional, full-stack solution in record time.

## 🚀 What it Covers
SafeTube Guardian bridges the gap between YouTube's massive library and a parent's need for safety.
- **AI Content Moderation**: Uses Gemini 3 Flash to analyze video metadata against custom parent-defined rules.
- **Dual-Mode Security**: A fun, restricted interface for children and a password-protected dashboard for parents.
- **Persistent Safety Rules**: Save allowed keywords and specific "safe" videos to a local database.
- **Language Selection**: Prefer content in specific languages (English, Spanish, Hindi, etc.) for better curation.
- **Safety Insights**: A detailed audit log showing exactly what the AI has blocked and why.

## 🛠️ Tech Stack
- **Frontend**: React 19, Tailwind CSS, Framer Motion (for smooth, professional animations).
- **Backend**: Express.js (Node.js).
- **Database**: SQLite (via `better-sqlite3`) for reliable data persistence.
- **AI**: Gemini 3 Flash SDK for real-time content analysis.
- **API**: YouTube Data API v3.

## 🔧 Getting Started

### 1. Prerequisites
You will need a YouTube Data API Key from the [Google Cloud Console](https://console.cloud.google.com/).

### 2. Environment Setup
Create a `.env` file (or set in your hosting provider) with:
```env
GEMINI_API_KEY="your-gemini-api-key"
YOUTUBE_API_KEY="your-youtube-api-key"
```

### 3. Usage
- **Default Parent Password**: `1234`
- Access the parent dashboard to set your "Safety Keywords" and "Strictness" levels.
- Search for videos in Parent Mode to add them to the permanent whitelist.

## 📈 My Journey
This project marks my first foray into building applications by "vibing" with AI. It allowed me to focus on product design, user safety logic, and high-level architecture while the AI handled the boilerplate and complex integration logic. It's a testament to how AI can empower individuals to build meaningful tools for their own lives.

---
Built with ❤️ and Gemini AI.
