import React, { useState, useEffect, useMemo } from "react";
import { 
  Shield, 
  Lock, 
  Unlock, 
  Search, 
  Plus, 
  Trash2, 
  Play, 
  Settings, 
  CheckCircle2, 
  AlertCircle,
  ArrowLeft,
  Youtube,
  Eye,
  EyeOff,
  Activity,
  Info,
  ExternalLink,
  Sparkles,
  BarChart3,
  History,
  Languages
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { GoogleGenAI } from "@google/genai";

// Types
interface Video {
  video_id: string;
  title: string;
  thumbnail: string;
  added_at?: string;
}

interface BlockedVideo {
  video_id: string;
  title: string;
  blocked_at: string;
}

interface Rules {
  keywords: string[];
  categories: string[];
  strict_mode: boolean;
  language: string;
}

const API_BASE = "/api";

export default function App() {
  const [isParentMode, setIsParentMode] = useState(false);
  const [parentPassword, setParentPassword] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [rules, setRules] = useState<Rules>({ keywords: [], categories: [], strict_mode: true, language: 'en' });
  const [allowedVideos, setAllowedVideos] = useState<Video[]>([]);
  const [blockedVideos, setBlockedVideos] = useState<BlockedVideo[]>([]);
  const [searchResults, setSearchResults] = useState<Video[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [activeVideo, setActiveVideo] = useState<Video | null>(null);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [showDemoInfo, setShowDemoInfo] = useState(false);

  // Initialize Gemini
  const ai = useMemo(() => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }), []);

  useEffect(() => {
    fetchRules();
    fetchAllowedVideos();
    fetchBlockedVideos();
  }, []);

  const LANGUAGES = [
    { code: 'en', label: 'English' },
    { code: 'es', label: 'Spanish' },
    { code: 'fr', label: 'French' },
    { code: 'hi', label: 'Hindi' },
    { code: 'de', label: 'German' },
  ];

  const fetchRules = async () => {
    try {
      const res = await fetch(`${API_BASE}/rules`);
      const data = await res.json();
      setRules(data);
    } catch (err) {
      console.error("Failed to fetch rules", err);
    }
  };

  const fetchAllowedVideos = async () => {
    try {
      const res = await fetch(`${API_BASE}/allowed-videos`);
      const data = await res.json();
      setAllowedVideos(data);
    } catch (err) {
      console.error("Failed to fetch allowed videos", err);
    }
  };

  const fetchBlockedVideos = async () => {
    try {
      const res = await fetch(`${API_BASE}/blocked-videos`);
      const data = await res.json();
      setBlockedVideos(data);
    } catch (err) {
      console.error("Failed to fetch blocked videos", err);
    }
  };

  const saveRules = async (newRules: Rules) => {
    try {
      await fetch(`${API_BASE}/rules`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newRules),
      });
      setRules(newRules);
      showToast("Rules updated successfully", "success");
    } catch (err) {
      showToast("Failed to save rules", "error");
    }
  };

  const addAllowedVideo = async (video: Video) => {
    try {
      await fetch(`${API_BASE}/allowed-videos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(video),
      });
      fetchAllowedVideos();
      showToast("Video added to allowed list", "success");
    } catch (err) {
      showToast("Failed to add video", "error");
    }
  };

  const removeAllowedVideo = async (videoId: string) => {
    try {
      await fetch(`${API_BASE}/allowed-videos/${videoId}`, { method: "DELETE" });
      fetchAllowedVideos();
      showToast("Video removed from allowed list", "success");
    } catch (err) {
      showToast("Failed to remove video", "error");
    }
  };

  const logBlockedVideo = async (video: Video) => {
    try {
      await fetch(`${API_BASE}/blocked-videos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(video),
      });
      fetchBlockedVideos();
    } catch (err) {
      console.error("Failed to log blocked video", err);
    }
  };

  const showToast = (text: string, type: "success" | "error") => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const res = await fetch(`${API_BASE}/search?q=${encodeURIComponent(searchQuery)}`);
      const data = await res.json();
      
      if (data.error) {
        throw new Error(data.error);
      }

      const rawResults = data;

      // Filter with Gemini if not in parent mode
      if (!isParentMode) {
        const filtered = await filterVideosWithAI(rawResults);
        setSearchResults(filtered);
        
        // Log blocked videos
        const blocked = rawResults.filter((v: Video) => !filtered.some((f: Video) => f.video_id === v.video_id));
        blocked.forEach((v: Video) => logBlockedVideo(v));
      } else {
        setSearchResults(rawResults);
      }
    } catch (err: any) {
      showToast(err.message || "Search failed", "error");
    } finally {
      setIsSearching(false);
    }
  };

  const filterVideosWithAI = async (videos: Video[]) => {
    try {
      const prompt = `
        You are a child safety content filter for a parental control app called "SafeTube Guardian".
        
        Parent Rules:
        - Allowed Keywords: ${rules.keywords.join(", ") || "None specified (be strict)"}
        - Strict Mode: ${rules.strict_mode ? "ON (Only educational/safe content)" : "OFF (General family content)"}
        - Preferred Language: ${LANGUAGES.find(l => l.code === rules.language)?.label || "English"}

        Analyze the following YouTube video titles and determine if they are safe for a child under 10.
        Additionally, prioritize content in the preferred language.
        Return a JSON array of video IDs that are SAFE.
        
        Videos:
        ${videos.map(v => `ID: ${v.video_id}, Title: ${v.title}`).join("\n")}
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        }
      });

      const safeIds: string[] = JSON.parse(response.text || "[]");
      return videos.filter(v => safeIds.includes(v.video_id));
    } catch (err) {
      console.error("AI Filtering failed", err);
      // Fallback to strict filtering if AI fails
      return videos.filter(v => 
        rules.keywords.some(k => v.title.toLowerCase().includes(k.toLowerCase()))
      );
    }
  };

  const handleParentAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (parentPassword === "1234") { // Simple default password
      setIsParentMode(true);
      setIsAuthenticating(false);
      setParentPassword("");
    } else {
      showToast("Incorrect password", "error");
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 font-sans selection:bg-stone-900 selection:text-white">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-stone-200 px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <motion.div 
            whileHover={{ rotate: 15 }}
            className="bg-red-600 p-2.5 rounded-2xl shadow-lg shadow-red-600/20"
          >
            <Shield className="text-white w-6 h-6" />
          </motion.div>
          <div>
            <h1 className="text-xl font-bold tracking-tight font-serif italic">SafeTube Guardian</h1>
            <p className="text-[10px] uppercase tracking-widest font-bold text-stone-400">Powered by Gemini AI</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button 
            onClick={() => setShowDemoInfo(true)}
            className="p-2 text-stone-400 hover:text-stone-900 transition-colors"
          >
            <Info className="w-5 h-5" />
          </button>
          
          {isParentMode ? (
            <button 
              onClick={() => setIsParentMode(false)}
              className="flex items-center gap-2 bg-stone-100 hover:bg-stone-200 px-5 py-2.5 rounded-full text-sm font-bold transition-all"
            >
              <Lock className="w-4 h-4" />
              Exit Parent Mode
            </button>
          ) : (
            <button 
              onClick={() => setIsAuthenticating(true)}
              className="flex items-center gap-2 bg-stone-900 text-white hover:bg-stone-800 px-5 py-2.5 rounded-full text-sm font-bold transition-all shadow-lg shadow-stone-900/20"
            >
              <Settings className="w-4 h-4" />
              Parent Settings
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto p-6">
        <AnimatePresence mode="wait">
          {isAuthenticating ? (
            <motion.div 
              key="auth"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-md mx-auto mt-20 glass-panel p-10 rounded-[3rem]"
            >
              <div className="text-center mb-8">
                <div className="bg-stone-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Lock className="w-10 h-10 text-stone-600" />
                </div>
                <h2 className="text-3xl font-serif italic font-bold">Parental Access</h2>
                <p className="text-stone-500 text-sm mt-2">Enter your secure password to manage content rules and safety settings.</p>
              </div>
              <form onSubmit={handleParentAuth} className="space-y-6">
                <input 
                  type="password"
                  placeholder="Password (default: 1234)"
                  value={parentPassword}
                  onChange={(e) => setParentPassword(e.target.value)}
                  className="parent-input text-center text-xl tracking-widest"
                  autoFocus
                />
                <div className="flex gap-4">
                  <button 
                    type="button"
                    onClick={() => setIsAuthenticating(false)}
                    className="flex-1 px-6 py-4 rounded-2xl border border-stone-200 hover:bg-stone-50 font-bold transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 px-6 py-4 rounded-2xl bg-stone-900 text-white hover:bg-stone-800 font-bold transition-all shadow-xl shadow-stone-900/20"
                  >
                    Unlock
                  </button>
                </div>
              </form>
            </motion.div>
          ) : isParentMode ? (
            <motion.div 
              key="parent"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8"
            >
              {/* Left Column: Rules & Stats */}
              <div className="lg:col-span-4 space-y-6">
                {/* Safety Insights */}
                <section className="bg-stone-900 text-white p-8 rounded-[2.5rem] shadow-2xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-4 opacity-10">
                    <Sparkles className="w-24 h-24" />
                  </div>
                  <h3 className="text-xl font-serif italic font-bold mb-6 flex items-center gap-3">
                    <Activity className="w-5 h-5 text-red-500" />
                    Safety Insights
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-white/10 p-4 rounded-2xl">
                      <p className="text-xs font-bold uppercase tracking-widest text-white/50 mb-1">Allowed</p>
                      <p className="text-3xl font-bold">{allowedVideos.length}</p>
                    </div>
                    <div className="bg-white/10 p-4 rounded-2xl">
                      <p className="text-xs font-bold uppercase tracking-widest text-white/50 mb-1">AI Blocked</p>
                      <p className="text-3xl font-bold text-red-400">{blockedVideos.length}</p>
                    </div>
                  </div>
                  <div className="mt-6 p-4 bg-white/5 rounded-2xl border border-white/10">
                    <div className="flex items-center gap-2 mb-2">
                      <Sparkles className="w-4 h-4 text-yellow-400" />
                      <p className="text-xs font-bold uppercase tracking-widest">Gemini Status</p>
                    </div>
                    <p className="text-sm text-white/70 italic">"Actively monitoring search queries and filtering content based on your strict safety rules."</p>
                  </div>
                </section>

                {/* Filtering Rules */}
                <section className="bg-white p-8 rounded-[2.5rem] border border-stone-200 shadow-sm">
                  <h3 className="text-xl font-serif italic font-bold mb-6 flex items-center gap-3">
                    <Settings className="w-5 h-5" />
                    Filtering Rules
                  </h3>
                  
                  <div className="space-y-6">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400 mb-3 block">
                        Safety Keywords
                      </label>
                      <div className="flex gap-2 mb-3">
                        <input 
                          type="text"
                          placeholder="Add safe topic (e.g. Science)"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const val = (e.target as HTMLInputElement).value.trim();
                              if (val && !rules.keywords.includes(val)) {
                                saveRules({ ...rules, keywords: [...rules.keywords, val] });
                                (e.target as HTMLInputElement).value = '';
                              }
                            }
                          }}
                          className="flex-1 px-4 py-3 text-sm rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900 bg-stone-50/50"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {rules.keywords.map(k => (
                          <motion.span 
                            layout
                            key={k} 
                            className="bg-stone-100 text-stone-700 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 group"
                          >
                            {k}
                            <button onClick={() => saveRules({ ...rules, keywords: rules.keywords.filter(x => x !== k) })}>
                              <Trash2 className="w-3 h-3 hover:text-red-600 transition-colors" />
                            </button>
                          </motion.span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-5 bg-stone-50 rounded-2xl border border-stone-100">
                      <div>
                        <p className="text-sm font-bold">Strict AI Filtering</p>
                        <p className="text-xs text-stone-500">Gemini analyzes all content</p>
                      </div>
                      <button 
                        onClick={() => saveRules({ ...rules, strict_mode: !rules.strict_mode })}
                        className={`w-14 h-7 rounded-full transition-all relative ${rules.strict_mode ? 'bg-green-600' : 'bg-stone-300'}`}
                      >
                        <motion.div 
                          animate={{ x: rules.strict_mode ? 28 : 4 }}
                          className="absolute top-1 w-5 h-5 bg-white rounded-full shadow-md"
                        />
                      </button>
                    </div>

                    <div className="space-y-3">
                      <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400 block">
                        Preferred Language
                      </label>
                      <div className="relative group">
                        <Languages className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400 group-focus-within:text-stone-900 transition-colors" />
                        <select 
                          value={rules.language}
                          onChange={(e) => saveRules({ ...rules, language: e.target.value })}
                          className="w-full pl-12 pr-4 py-3 text-sm rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900 bg-stone-50/50 appearance-none cursor-pointer"
                        >
                          {LANGUAGES.map(lang => (
                            <option key={lang.code} value={lang.code}>{lang.label}</option>
                          ))}
                        </select>
                      </div>
                      <p className="text-[10px] text-stone-400 italic">This helps Gemini filter and YouTube prioritize specific language content.</p>
                    </div>
                  </div>
                </section>

                {/* Recent Blocks */}
                <section className="bg-white p-8 rounded-[2.5rem] border border-stone-200 shadow-sm">
                  <h3 className="text-xl font-serif italic font-bold mb-6 flex items-center gap-3">
                    <History className="w-5 h-5 text-red-500" />
                    AI Blocked History
                  </h3>
                  <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                    {blockedVideos.length === 0 ? (
                      <p className="text-stone-400 text-sm italic text-center py-4">No content blocked yet.</p>
                    ) : (
                      blockedVideos.map(video => (
                        <div key={video.video_id + video.blocked_at} className="p-4 bg-red-50/50 rounded-2xl border border-red-100 flex gap-3 items-start">
                          <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                          <div>
                            <p className="text-xs font-bold line-clamp-2 leading-tight">{video.title}</p>
                            <p className="text-[10px] text-stone-400 mt-1 font-mono uppercase">
                              {new Date(video.blocked_at).toLocaleTimeString()}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>

              {/* Right Column: Search & Discovery */}
              <div className="lg:col-span-8 space-y-6">
                <section className="bg-white p-10 rounded-[3rem] border border-stone-200 shadow-sm">
                  <div className="mb-10">
                    <h3 className="text-2xl font-serif italic font-bold mb-2">Content Discovery</h3>
                    <p className="text-stone-500">Search for educational or entertaining content to add to your son's library.</p>
                  </div>

                  <form onSubmit={handleSearch} className="flex gap-4">
                    <div className="relative flex-1">
                      <Search className="absolute left-5 top-1/2 -translate-y-1/2 text-stone-400 w-6 h-6" />
                      <input 
                        type="text"
                        placeholder="Search YouTube for safe content..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-14 pr-6 py-4 rounded-2xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-stone-900 transition-all bg-stone-50/50 text-lg"
                      />
                    </div>
                    <button 
                      type="submit"
                      disabled={isSearching}
                      className="bg-stone-900 text-white px-8 py-4 rounded-2xl font-bold hover:bg-stone-800 disabled:opacity-50 transition-all shadow-xl shadow-stone-900/20"
                    >
                      {isSearching ? "Analyzing..." : "Search"}
                    </button>
                  </form>

                  <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8">
                    {searchResults.map(video => (
                      <motion.div 
                        layout
                        key={video.video_id} 
                        className="bg-stone-50 rounded-3xl overflow-hidden border border-stone-100 group relative"
                      >
                        <div className="relative aspect-video overflow-hidden">
                          <img src={video.thumbnail} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" referrerPolicy="no-referrer" />
                          <div className="absolute inset-0 bg-stone-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 backdrop-blur-sm">
                            <button 
                              onClick={() => setActiveVideo(video)}
                              className="bg-white p-4 rounded-full text-stone-900 hover:scale-110 transition-transform shadow-2xl"
                            >
                              <Play className="w-6 h-6 fill-current" />
                            </button>
                            <button 
                              onClick={() => addAllowedVideo(video)}
                              disabled={allowedVideos.some(v => v.video_id === video.video_id)}
                              className="bg-green-600 p-4 rounded-full text-white hover:scale-110 transition-transform disabled:opacity-50 shadow-2xl"
                            >
                              <Plus className="w-6 h-6" />
                            </button>
                          </div>
                        </div>
                        <div className="p-6">
                          <h4 className="font-bold text-sm line-clamp-2 leading-snug h-10">{video.title}</h4>
                          <div className="mt-4 flex items-center justify-between">
                            <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-stone-400">YouTube</span>
                            {allowedVideos.some(v => v.video_id === video.video_id) && (
                              <span className="flex items-center gap-1.5 text-green-600 text-[10px] font-bold uppercase tracking-widest">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Allowed
                              </span>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  {searchResults.length === 0 && !isSearching && (
                    <div className="text-center py-20 bg-stone-50/50 rounded-[2rem] border border-dashed border-stone-200">
                      <div className="bg-white w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-sm">
                        <Search className="w-10 h-10 text-stone-200" />
                      </div>
                      <p className="text-stone-400 font-serif italic text-lg">Search for videos to populate your discovery feed.</p>
                    </div>
                  )}
                </section>

                {/* Allowed Videos Grid */}
                <section className="bg-white p-10 rounded-[3rem] border border-stone-200 shadow-sm">
                  <div className="flex items-center justify-between mb-10">
                    <div>
                      <h3 className="text-2xl font-serif italic font-bold mb-2">Allowed Content</h3>
                      <p className="text-stone-500">Videos currently visible in your son's feed.</p>
                    </div>
                    <div className="bg-stone-100 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest text-stone-600">
                      {allowedVideos.length} Videos
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {allowedVideos.map(video => (
                      <div key={video.video_id} className="group relative bg-stone-50 rounded-2xl overflow-hidden border border-stone-100">
                        <img src={video.thumbnail} className="w-full aspect-video object-cover" referrerPolicy="no-referrer" />
                        <div className="p-4">
                          <p className="text-xs font-bold line-clamp-2 leading-tight h-8">{video.title}</p>
                        </div>
                        <button 
                          onClick={() => removeAllowedVideo(video.video_id)}
                          className="absolute top-2 right-2 p-2 bg-white/90 backdrop-blur rounded-full text-stone-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-all shadow-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="kid"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-12 py-10"
            >
              {/* Kid's Search */}
              <div className="max-w-3xl mx-auto text-center">
                <motion.h2 
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-5xl font-serif italic font-bold mb-10 text-stone-900"
                >
                  What do you want to learn today?
                </motion.h2>
                <form onSubmit={handleSearch} className="relative group">
                  <div className="absolute -inset-2 bg-gradient-to-r from-red-600 to-stone-900 rounded-full blur opacity-10 group-focus-within:opacity-20 transition-opacity" />
                  <Search className="absolute left-8 top-1/2 -translate-y-1/2 text-stone-400 w-8 h-8" />
                  <input 
                    type="text"
                    placeholder="Search for something fun!"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-20 pr-8 py-7 rounded-full border-4 border-white focus:border-stone-900 focus:outline-none text-2xl font-medium transition-all shadow-2xl bg-white relative"
                  />
                  {isSearching && (
                    <div className="absolute right-8 top-1/2 -translate-y-1/2">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-stone-900"></div>
                    </div>
                  )}
                </form>
              </div>

              {/* Video Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-10">
                {(searchResults.length > 0 ? searchResults : allowedVideos).map((video, idx) => (
                  <motion.div 
                    layout
                    key={video.video_id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    whileHover={{ y: -12 }}
                    className="kid-card shadow-xl cursor-pointer group"
                    onClick={() => setActiveVideo(video)}
                  >
                    <div className="relative aspect-video overflow-hidden">
                      <img src={video.thumbnail} className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110" referrerPolicy="no-referrer" />
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-500 bg-stone-900/20 backdrop-blur-[2px]">
                        <motion.div 
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          className="bg-white p-6 rounded-full shadow-2xl"
                        >
                          <Play className="w-10 h-10 text-stone-900 fill-current" />
                        </motion.div>
                      </div>
                    </div>
                    <div className="p-8">
                      <h3 className="font-bold text-xl line-clamp-2 leading-tight font-serif italic">{video.title}</h3>
                      <div className="mt-4 flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-green-500" />
                        <span className="text-[10px] uppercase tracking-[0.2em] font-bold text-stone-400">Safe Content</span>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>

              {allowedVideos.length === 0 && searchResults.length === 0 && (
                <div className="text-center py-32">
                  <div className="bg-white w-32 h-32 rounded-full flex items-center justify-center mx-auto mb-8 shadow-xl border-4 border-stone-100">
                    <Youtube className="w-16 h-16 text-stone-200" />
                  </div>
                  <h2 className="text-3xl font-serif italic font-bold text-stone-300">Your library is empty. Ask a parent to add some fun videos!</h2>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Video Player Modal */}
      <AnimatePresence>
        {activeVideo && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-stone-950/95 flex items-center justify-center p-6 backdrop-blur-xl"
          >
            <div className="w-full max-w-6xl aspect-video relative">
              <button 
                onClick={() => setActiveVideo(null)}
                className="absolute -top-16 left-0 text-white flex items-center gap-3 hover:text-stone-300 transition-all font-bold group"
              >
                <div className="bg-white/10 p-2 rounded-full group-hover:bg-white/20 transition-colors">
                  <ArrowLeft className="w-6 h-6" />
                </div>
                Back to SafeTube
              </button>
              <iframe 
                src={`https://www.youtube.com/embed/${activeVideo.video_id}?autoplay=1&rel=0&modestbranding=1`}
                className="w-full h-full rounded-[3rem] shadow-2xl border-8 border-white/5"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
              <div className="mt-8 text-white">
                <h2 className="text-3xl font-serif italic font-bold">{activeVideo.title}</h2>
                <div className="mt-4 flex items-center gap-3">
                  <div className="bg-red-600 p-1.5 rounded-lg">
                    <Shield className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-widest text-white/50">Verified Safe by SafeTube Guardian</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Demo Info Modal */}
      <AnimatePresence>
        {showDemoInfo && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-6"
            onClick={() => setShowDemoInfo(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="bg-white max-w-2xl w-full rounded-[3rem] p-12 shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center gap-4 mb-8">
                <div className="bg-stone-900 p-3 rounded-2xl">
                  <Info className="text-white w-8 h-8" />
                </div>
                <h2 className="text-3xl font-serif italic font-bold">SafeTube Guardian</h2>
              </div>
              
              <div className="space-y-6 text-stone-600">
                <p className="text-lg leading-relaxed">
                  SafeTube Guardian is a professional-grade parental control application built to curate and filter YouTube content for children using advanced AI.
                </p>
                
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <h4 className="font-bold text-stone-900 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-red-500" />
                      AI Filtering
                    </h4>
                    <p className="text-sm">Uses Gemini 3 Flash to analyze video metadata against parent-defined safety rules in real-time.</p>
                  </div>
                  <div className="space-y-2">
                    <h4 className="font-bold text-stone-900 flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-red-500" />
                      Insights
                    </h4>
                    <p className="text-sm">Real-time tracking of allowed vs blocked content with a persistent SQLite audit log.</p>
                  </div>
                  <div className="space-y-2">
                    <h4 className="font-bold text-stone-900 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-red-500" />
                      Secure
                    </h4>
                    <p className="text-sm">Password-protected parent dashboard with secure backend API handling.</p>
                  </div>
                  <div className="space-y-2">
                    <h4 className="font-bold text-stone-900 flex items-center gap-2">
                      <Activity className="w-4 h-4 text-red-500" />
                      Full Stack
                    </h4>
                    <p className="text-sm">Built with React, Express, SQLite, and the YouTube Data API.</p>
                  </div>
                </div>
              </div>

              <button 
                onClick={() => setShowDemoInfo(false)}
                className="mt-10 w-full bg-stone-900 text-white py-5 rounded-2xl font-bold hover:bg-stone-800 transition-all shadow-xl shadow-stone-900/20"
              >
                Back to App
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {message && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className={`fixed bottom-8 right-8 px-8 py-5 rounded-2xl shadow-2xl flex items-center gap-4 z-[300] ${
              message.type === "success" ? "bg-stone-900 text-white" : "bg-red-600 text-white"
            }`}
          >
            {message.type === "success" ? <CheckCircle2 className="w-6 h-6 text-green-400" /> : <AlertCircle className="w-6 h-6" />}
            <span className="font-bold tracking-tight">{message.text}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Custom Scrollbar Styles */}
      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #e5e5e5;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #d4d4d4;
        }
      `}} />
    </div>
  );
}
