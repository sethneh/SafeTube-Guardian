import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("safetube.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS rules (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    keywords TEXT DEFAULT '[]',
    categories TEXT DEFAULT '[]',
    strict_mode INTEGER DEFAULT 1,
    language TEXT DEFAULT 'en'
  );
  
  INSERT OR IGNORE INTO rules (id, keywords, categories, strict_mode, language) 
  VALUES (1, '[]', '[]', 1, 'en');

  CREATE TABLE IF NOT EXISTS allowed_videos (
    video_id TEXT PRIMARY KEY,
    title TEXT,
    thumbnail TEXT,
    added_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS blocked_videos (
    video_id TEXT PRIMARY KEY,
    title TEXT,
    blocked_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/rules", (req, res) => {
    const rules = db.prepare("SELECT * FROM rules WHERE id = 1").get();
    res.json({
      ...rules,
      keywords: JSON.parse(rules.keywords),
      categories: JSON.parse(rules.categories),
      strict_mode: !!rules.strict_mode,
      language: rules.language || 'en'
    });
  });

  app.post("/api/rules", (req, res) => {
    const { keywords, categories, strict_mode, language } = req.body;
    db.prepare(`
      UPDATE rules 
      SET keywords = ?, categories = ?, strict_mode = ?, language = ? 
      WHERE id = 1
    `).run(
      JSON.stringify(keywords || []),
      JSON.stringify(categories || []),
      strict_mode ? 1 : 0,
      language || 'en'
    );
    res.json({ success: true });
  });

  app.get("/api/allowed-videos", (req, res) => {
    const videos = db.prepare("SELECT * FROM allowed_videos ORDER BY added_at DESC").all();
    res.json(videos);
  });

  app.post("/api/allowed-videos", (req, res) => {
    const { video_id, title, thumbnail } = req.body;
    db.prepare(`
      INSERT OR REPLACE INTO allowed_videos (video_id, title, thumbnail) 
      VALUES (?, ?, ?)
    `).run(video_id, title, thumbnail);
    res.json({ success: true });
  });

  app.delete("/api/allowed-videos/:id", (req, res) => {
    db.prepare("DELETE FROM allowed_videos WHERE video_id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.get("/api/blocked-videos", (req, res) => {
    const videos = db.prepare("SELECT * FROM blocked_videos ORDER BY blocked_at DESC").all();
    res.json(videos);
  });

  app.post("/api/blocked-videos", (req, res) => {
    const { video_id, title } = req.body;
    db.prepare(`
      INSERT OR REPLACE INTO blocked_videos (video_id, title) 
      VALUES (?, ?)
    `).run(video_id, title);
    res.json({ success: true });
  });

  app.get("/api/search", async (req, res) => {
    const { q } = req.query;
    const apiKey = process.env.YOUTUBE_API_KEY;

    if (!apiKey) {
      return res.status(500).json({ error: "YouTube API Key is not configured on the server." });
    }

    try {
      const rules = db.prepare("SELECT language FROM rules WHERE id = 1").get();
      const language = rules?.language || 'en';

      const response = await fetch(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=10&q=${encodeURIComponent(
          q as string
        )}&type=video&relevanceLanguage=${language}&key=${apiKey}`
      );
      const data = await response.json();
      
      if (data.error) {
        return res.status(data.error.code || 500).json({ error: data.error.message });
      }

      const results = data.items.map((item: any) => ({
        video_id: item.id.videoId,
        title: item.snippet.title,
        thumbnail: item.snippet.thumbnails.medium.url,
      }));

      res.json(results);
    } catch (err: any) {
      res.status(500).json({ error: err.message || "Search failed" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
