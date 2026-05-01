"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageCircle,
  X,
  Send,
  Sparkles,
  Mic,
  Paperclip,
  Smile,
  MoreVertical,
  Loader2,
  ChevronLeft,
  Zap,
} from "lucide-react";

/* ──────────────────────────────────────────────────────────
   FRESHIBY ChatWidget — Premium iOS-Inspired Glassmorphism
   Floating chatbot with Normal Mode and Prediction Mode.
   Embeds on every page via layout.tsx.
────────────────────────────────────────────────────────── */

interface RagInfo {
  intent: string | null;
  sources: Record<string, number> | null;
  dataPointsUsed: number;
}

interface Message {
  id: string;
  role: "user" | "bot";
  content: string;
  mode: "normal" | "prediction";
  confidence?: number | null;
  rag?: RagInfo | null;
  timestamp: Date;
}

interface OnboardingData {
  householdSize: number;
  dietaryPreferences: string[];
  monthlyGroceryBudget: number;
}

const DIETARY_OPTIONS = [
  "Vegetarian",
  "Non-Vegetarian",
  "Vegan",
  "Eggetarian",
  "Gluten-Free",
  "Keto",
  "No Preference",
];

const formatTime = (date: Date) =>
  new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);

/* ──────── Typing Indicator ──────── */
function TypingIndicator() {
  return (
    <div className="flex items-end gap-2 px-1">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 text-sm backdrop-blur-md">
        🛒
      </div>
      <div className="rounded-2xl rounded-bl-[4px] border border-white/10 bg-white/10 px-4 py-3 backdrop-blur-xl">
        <div className="flex items-center gap-1">
          <span className="inline-block h-[7px] w-[7px] animate-bounce rounded-full bg-white/60 [animation-delay:0ms]" />
          <span className="inline-block h-[7px] w-[7px] animate-bounce rounded-full bg-white/50 [animation-delay:150ms]" />
          <span className="inline-block h-[7px] w-[7px] animate-bounce rounded-full bg-white/40 [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  );
}

/* ──────── Message Bubble ──────── */
function MessageBubble({
  msg,
  isPredictionMode,
}: {
  msg: Message;
  isPredictionMode: boolean;
}) {
  const isUser = msg.role === "user";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={`flex ${isUser ? "justify-end" : "justify-start"} w-full`}
    >
      <div
        className={`flex max-w-[75%] items-end gap-2 md:max-w-[60%] ${
          isUser ? "flex-row-reverse" : "flex-row"
        }`}
      >
        {/* Avatar */}
        {!isUser && (
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/20 text-sm backdrop-blur-md">
            {isPredictionMode ? "🔮" : "🛒"}
          </div>
        )}

        <div className="flex flex-col gap-0.5">
          {/* Bubble */}
          <div
            className={`relative overflow-hidden rounded-2xl px-[14px] py-[10px] shadow-lg ${
              isUser
                ? isPredictionMode
                  ? "rounded-br-[4px] bg-gradient-to-br from-violet-600 to-purple-700 text-white"
                  : "rounded-br-[4px] bg-gradient-to-br from-[#4A90D9] to-[#357ABD] text-white"
                : "rounded-bl-[4px] border border-white/[0.12] bg-white/[0.08] text-white/95 backdrop-blur-2xl"
            }`}
          >
            {/* Glass shimmer on incoming */}
            {!isUser && (
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.06] to-transparent" />
            )}
            <p className="relative whitespace-pre-wrap text-[13.5px] leading-[1.55] md:text-[14.5px]">
              {msg.content}
            </p>

            {/* Confidence badge */}
            {msg.confidence != null && (
              <div className="mt-2 flex items-center gap-[6px] border-t border-white/10 pt-2 text-[11px] text-white/70">
                <span
                  className="inline-block h-[6px] w-[6px] rounded-full"
                  style={{
                    background:
                      msg.confidence >= 80
                        ? "#22c55e"
                        : msg.confidence >= 50
                        ? "#eab308"
                        : "#ef4444",
                    boxShadow: `0 0 6px ${
                      msg.confidence >= 80
                        ? "#22c55e80"
                        : msg.confidence >= 50
                        ? "#eab30880"
                        : "#ef444480"
                    }`,
                  }}
                />
                Confidence: {msg.confidence}%
              </div>
            )}

            {/* RAG Source Badges */}
            {msg.rag?.sources && Object.values(msg.rag.sources).some(v => v > 0) && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
                <span className="text-[9px] font-bold uppercase tracking-wider text-white/30">Sources:</span>
                {(msg.rag.sources.products ?? 0) > 0 && <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">📦 {msg.rag.sources.products} products</span>}
                {(msg.rag.sources.orders ?? 0) > 0 && <span className="rounded-full bg-blue-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-blue-300">🛒 {msg.rag.sources.orders} orders</span>}
                {(msg.rag.sources.demands ?? 0) > 0 && <span className="rounded-full bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-violet-300">📊 {msg.rag.sources.demands} demands</span>}
                {(msg.rag.sources.clusters ?? 0) > 0 && <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300">⚡ {msg.rag.sources.clusters} clusters</span>}
              </div>
            )}
          </div>

          {/* Timestamp */}
          <span
            className={`px-1 text-[10px] tracking-wide ${
              isUser ? "text-right text-white/40" : "text-white/35"
            }`}
          >
            {formatTime(msg.timestamp)}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

/* ──────────────────────────────────────────────────────────
   Main Component
────────────────────────────────────────────────────────── */

export default function ChatWidget() {
  const { data: session } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const [isPredictionMode, setIsPredictionMode] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [onboarding, setOnboarding] = useState<OnboardingData>({
    householdSize: 2,
    dietaryPreferences: [],
    monthlyGroceryBudget: 5000,
  });
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  // Focus input when chat opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 350);
    }
  }, [isOpen]);

  // Check if onboarding is needed when switching to prediction mode
  const handleModeToggle = useCallback(async () => {
    if (!isPredictionMode && session?.user?.id) {
      try {
        const res = await fetch("/api/user/prediction-profile");
        const data = await res.json();
        if (!data.profile?.onboardingCompleted) {
          setShowOnboarding(true);
          setOnboardingStep(0);
          setIsPredictionMode(true);
          return;
        }
      } catch {
        // Continue without onboarding
      }
    }
    setIsPredictionMode(!isPredictionMode);
  }, [isPredictionMode, session?.user?.id]);

  const handleOnboardingSubmit = async () => {
    try {
      await fetch("/api/user/prediction-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(onboarding),
      });
      setShowOnboarding(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: "bot",
          content:
            "🎯 Prediction Mode is now active! I've saved your profile. The more you use FRESHIBY, the more accurate my predictions will become. Ask me anything!",
          mode: "prediction",
          confidence: null,
          timestamp: new Date(),
        },
      ]);
    } catch {
      setShowOnboarding(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: input.trim(),
      mode: isPredictionMode ? "prediction" : "normal",
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: userMsg.content,
          mode: isPredictionMode ? "prediction" : "normal",
        }),
      });

      const data = await res.json();

      const botMsg: Message = {
        id: `bot-${Date.now()}`,
        role: "bot",
        content: data.answer || "Sorry, I couldn't process that request.",
        mode: data.mode || "normal",
        confidence: data.confidence,
        rag: data.rag || null,
        timestamp: new Date(),
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-error-${Date.now()}`,
          role: "bot",
          content:
            "Sorry, I'm having trouble connecting. Please try again in a moment.",
          mode: isPredictionMode ? "prediction" : "normal",
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  /* ──────────────────────────────────────────────────────
     RENDER
  ────────────────────────────────────────────────────── */

  return (
    <>
      {/* ═══════ Floating Action Button ═══════ */}
      <motion.button
        id="freshiby-chat-button"
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.9 }}
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="fixed bottom-6 right-6 z-[9999] flex h-[60px] w-[60px] items-center justify-center rounded-full border-0 shadow-[0_8px_32px_rgba(0,0,0,0.3)] transition-shadow duration-300 hover:shadow-[0_12px_40px_rgba(0,0,0,0.4)] md:bottom-8 md:right-8"
        style={{
          background: isPredictionMode
            ? "linear-gradient(135deg, #7c3aed, #a855f7)"
            : "linear-gradient(135deg, #4A90D9, #6366f1)",
          cursor: "pointer",
        }}
      >
        <AnimatePresence mode="wait">
          {isOpen ? (
            <motion.div
              key="close"
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <X className="h-6 w-6 text-white" />
            </motion.div>
          ) : (
            <motion.div
              key="chat"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
            >
              <MessageCircle className="h-6 w-6 text-white" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Prediction mode pulse */}
        {isPredictionMode && !isOpen && (
          <span className="absolute -right-[1px] -top-[1px] flex h-4 w-4">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-purple-400 opacity-75" />
            <span className="relative inline-flex h-4 w-4 rounded-full border-2 border-white bg-purple-500" />
          </span>
        )}
      </motion.button>

      {/* ═══════ Chat Panel ═══════ */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="freshiby-chat-drawer"
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{
              duration: 0.35,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="fixed bottom-[100px] right-4 z-[9998] flex w-[380px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-3xl shadow-[0_32px_80px_-12px_rgba(0,0,0,0.6)] md:bottom-[108px] md:right-8 md:w-[420px]"
            style={{
              height: "min(600px, calc(100vh - 160px))",
              background:
                "linear-gradient(165deg, rgba(30,40,80,0.92) 0%, rgba(20,20,50,0.96) 50%, rgba(15,15,40,0.98) 100%)",
              border: "1px solid rgba(255,255,255,0.08)",
              backdropFilter: "blur(40px)",
              WebkitBackdropFilter: "blur(40px)",
            }}
          >
            {/* ──── Background gradient overlay ──── */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background: isPredictionMode
                  ? "radial-gradient(circle at 20% 0%, rgba(124,58,237,0.15), transparent 50%), radial-gradient(circle at 80% 100%, rgba(168,85,247,0.08), transparent 40%)"
                  : "radial-gradient(circle at 20% 0%, rgba(74,144,217,0.15), transparent 50%), radial-gradient(circle at 80% 100%, rgba(99,102,241,0.08), transparent 40%)",
              }}
            />

            {/* ──── Header (Sticky) ──── */}
            <div
              className="relative z-10 flex shrink-0 items-center justify-between px-5 py-4 md:py-[18px]"
              style={{
                background: "rgba(255,255,255,0.04)",
                borderBottom: "1px solid rgba(255,255,255,0.06)",
                backdropFilter: "blur(20px)",
              }}
            >
              <div className="flex items-center gap-3">
                {/* Group Avatar */}
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-full text-lg"
                  style={{
                    background: isPredictionMode
                      ? "linear-gradient(135deg, rgba(124,58,237,0.3), rgba(168,85,247,0.2))"
                      : "linear-gradient(135deg, rgba(74,144,217,0.3), rgba(99,102,241,0.2))",
                    border: "1px solid rgba(255,255,255,0.12)",
                  }}
                >
                  {isPredictionMode ? "🔮" : "🛒"}
                </div>

                <div>
                  <h3 className="text-[15px] font-bold tracking-tight text-white md:text-[16px]">
                    FRESHIBY{isPredictionMode ? " Predictions" : " Support"}
                  </h3>
                  <p className="mt-[1px] text-[11px] font-medium text-white/50">
                    {isPredictionMode
                      ? "AI-powered predictions"
                      : "Always here to help"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {/* Mode Toggle */}
                <button
                  id="mode-toggle-btn"
                  onClick={handleModeToggle}
                  className="flex items-center gap-[5px] rounded-full px-3 py-[6px] text-[11px] font-semibold text-white/80 transition-all duration-200 hover:bg-white/10"
                  style={{
                    background: isPredictionMode
                      ? "rgba(124,58,237,0.25)"
                      : "rgba(255,255,255,0.08)",
                    border: `1px solid ${
                      isPredictionMode
                        ? "rgba(168,85,247,0.3)"
                        : "rgba(255,255,255,0.1)"
                    }`,
                  }}
                >
                  {isPredictionMode ? (
                    <Sparkles className="h-3 w-3 text-purple-300" />
                  ) : (
                    <Zap className="h-3 w-3 text-white/60" />
                  )}
                  {isPredictionMode ? "Predict" : "Normal"}
                </button>

                {/* Menu */}
                <button
                  className="flex h-8 w-8 items-center justify-center rounded-full text-white/50 transition-colors hover:bg-white/10 hover:text-white/80"
                  aria-label="Menu"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* ──── Onboarding Flow ──── */}
            {showOnboarding ? (
              <div className="relative z-10 flex flex-1 flex-col gap-5 overflow-y-auto p-6">
                <div className="text-center">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-500/15 text-2xl backdrop-blur-md">
                    🎯
                  </div>
                  <h4 className="text-[16px] font-bold text-white">
                    Let&apos;s personalize your predictions
                  </h4>
                  <p className="mt-1 text-[12px] text-white/45">
                    Answer 3 quick questions for better accuracy
                  </p>
                </div>

                {/* Progress dots */}
                <div className="flex justify-center gap-2">
                  {[0, 1, 2].map((step) => (
                    <div
                      key={step}
                      className={`h-[6px] rounded-full transition-all duration-300 ${
                        step === onboardingStep
                          ? "w-6 bg-purple-400"
                          : step < onboardingStep
                          ? "w-[6px] bg-purple-400/60"
                          : "w-[6px] bg-white/15"
                      }`}
                    />
                  ))}
                </div>

                <AnimatePresence mode="wait">
                  {onboardingStep === 0 && (
                    <motion.div
                      key="step0"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex flex-col gap-3"
                    >
                      <label className="text-[13px] font-semibold text-white/80">
                        How many people in your household?
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={onboarding.householdSize}
                        onChange={(e) =>
                          setOnboarding({
                            ...onboarding,
                            householdSize: parseInt(e.target.value) || 1,
                          })
                        }
                        className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-[15px] font-medium text-white outline-none backdrop-blur-md transition-colors focus:border-purple-400/40 focus:bg-white/[0.09]"
                      />
                      <button
                        onClick={() => setOnboardingStep(1)}
                        className="rounded-2xl bg-gradient-to-r from-purple-600 to-violet-600 py-3 text-[14px] font-bold text-white shadow-lg shadow-purple-500/20 transition-all hover:shadow-purple-500/30"
                      >
                        Next →
                      </button>
                    </motion.div>
                  )}

                  {onboardingStep === 1 && (
                    <motion.div
                      key="step1"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex flex-col gap-3"
                    >
                      <label className="text-[13px] font-semibold text-white/80">
                        Dietary preferences
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {DIETARY_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            onClick={() => {
                              const prefs =
                                onboarding.dietaryPreferences.includes(opt)
                                  ? onboarding.dietaryPreferences.filter(
                                      (p) => p !== opt
                                    )
                                  : [...onboarding.dietaryPreferences, opt];
                              setOnboarding({
                                ...onboarding,
                                dietaryPreferences: prefs,
                              });
                            }}
                            className={`rounded-full px-3.5 py-[7px] text-[12px] font-semibold transition-all duration-200 ${
                              onboarding.dietaryPreferences.includes(opt)
                                ? "border-purple-400/50 bg-purple-500/25 text-purple-200"
                                : "border-white/10 bg-white/[0.05] text-white/60 hover:bg-white/[0.08]"
                            }`}
                            style={{
                              border: `1px solid ${
                                onboarding.dietaryPreferences.includes(opt)
                                  ? "rgba(168,85,247,0.4)"
                                  : "rgba(255,255,255,0.1)"
                              }`,
                            }}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setOnboardingStep(0)}
                          className="flex items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-[13px] font-semibold text-white/60 transition-colors hover:bg-white/[0.08]"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          Back
                        </button>
                        <button
                          onClick={() => setOnboardingStep(2)}
                          className="flex-1 rounded-2xl bg-gradient-to-r from-purple-600 to-violet-600 py-3 text-[14px] font-bold text-white shadow-lg shadow-purple-500/20 transition-all hover:shadow-purple-500/30"
                        >
                          Next →
                        </button>
                      </div>
                    </motion.div>
                  )}

                  {onboardingStep === 2 && (
                    <motion.div
                      key="step2"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex flex-col gap-3"
                    >
                      <label className="text-[13px] font-semibold text-white/80">
                        Monthly grocery budget (₹)
                      </label>
                      <input
                        type="number"
                        min={500}
                        step={500}
                        value={onboarding.monthlyGroceryBudget}
                        onChange={(e) =>
                          setOnboarding({
                            ...onboarding,
                            monthlyGroceryBudget:
                              parseInt(e.target.value) || 1000,
                          })
                        }
                        className="rounded-2xl border border-white/10 bg-white/[0.06] px-4 py-3 text-[15px] font-medium text-white outline-none backdrop-blur-md transition-colors focus:border-purple-400/40 focus:bg-white/[0.09]"
                      />
                      <div className="flex gap-2">
                        <button
                          onClick={() => setOnboardingStep(1)}
                          className="flex items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.05] px-4 py-3 text-[13px] font-semibold text-white/60 transition-colors hover:bg-white/[0.08]"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                          Back
                        </button>
                        <button
                          onClick={handleOnboardingSubmit}
                          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-purple-600 to-violet-600 py-3 text-[14px] font-bold text-white shadow-lg shadow-purple-500/20 transition-all hover:shadow-purple-500/30"
                        >
                          <Sparkles className="h-4 w-4" />
                          Start Predicting
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <>
                {/* ──── Messages Area ──── */}
                <div
                  className="freshiby-chat-scroll relative z-10 flex flex-1 flex-col gap-[14px] overflow-y-auto overscroll-contain px-4 py-4 md:px-6"
                  style={{
                    scrollbarWidth: "thin",
                    scrollbarColor: "rgba(255,255,255,0.08) transparent",
                  }}
                >
                  {messages.length === 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.2 }}
                      className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-8 text-center"
                    >
                      <div
                        className="flex h-16 w-16 items-center justify-center rounded-[20px] text-3xl"
                        style={{
                          background: isPredictionMode
                            ? "linear-gradient(135deg, rgba(124,58,237,0.2), rgba(168,85,247,0.1))"
                            : "linear-gradient(135deg, rgba(74,144,217,0.2), rgba(99,102,241,0.1))",
                          border: "1px solid rgba(255,255,255,0.08)",
                        }}
                      >
                        {isPredictionMode ? "🔮" : "👋"}
                      </div>
                      <h4 className="text-[15px] font-bold text-white/90">
                        {isPredictionMode
                          ? "Ask me anything"
                          : "Hi there! How can I help?"}
                      </h4>
                      <p className="max-w-[260px] whitespace-pre-line text-[12px] leading-relaxed text-white/40">
                        {isPredictionMode
                          ? '"Will I run out of milk soon?"\n"Am I going over budget?"\n"What am I forgetting to buy?"'
                          : "Ask about your orders, products, or anything FRESHIBY can help with!"}
                      </p>

                      {/* Quick suggestions */}
                      <div className="mt-2 flex flex-wrap justify-center gap-2">
                        {(isPredictionMode
                          ? ["Weekly forecast", "Budget check", "Smart list"]
                          : ["Order status", "Product search", "Delivery help"]
                        ).map((suggestion) => (
                          <button
                            key={suggestion}
                            onClick={() => {
                              setInput(suggestion);
                              inputRef.current?.focus();
                            }}
                            className="rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-[6px] text-[11px] font-semibold text-white/50 transition-all duration-200 hover:border-white/20 hover:bg-white/[0.08] hover:text-white/70"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}

                  {messages.map((msg) => (
                    <MessageBubble
                      key={msg.id}
                      msg={msg}
                      isPredictionMode={isPredictionMode}
                    />
                  ))}

                  {/* Typing indicator */}
                  {isLoading && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      <TypingIndicator />
                    </motion.div>
                  )}

                  <div ref={messagesEndRef} className="h-1 shrink-0" />
                </div>

                {/* ──── Input Bar (Sticky Bottom) ──── */}
                <div
                  className="relative z-10 shrink-0 px-3 pb-3 pt-2 md:px-4 md:pb-4"
                  style={{
                    background: "rgba(15,15,35,0.6)",
                    borderTop: "1px solid rgba(255,255,255,0.05)",
                    backdropFilter: "blur(20px)",
                  }}
                >
                  <div
                    className="flex items-center gap-2 rounded-[20px] px-3 py-[6px] md:px-4"
                    style={{
                      background: "rgba(255,255,255,0.06)",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    {/* Emoji button */}
                    <button
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/35 transition-colors hover:bg-white/[0.06] hover:text-white/60"
                      aria-label="Emoji"
                    >
                      <Smile className="h-[18px] w-[18px]" />
                    </button>

                    {/* Input */}
                    <input
                      ref={inputRef}
                      id="chat-input"
                      type="text"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={
                        isPredictionMode
                          ? "Ask me a prediction..."
                          : "Type a message..."
                      }
                      disabled={isLoading}
                      className="min-w-0 flex-1 bg-transparent py-[7px] text-[13.5px] font-medium text-white outline-none placeholder:text-white/25 disabled:opacity-50"
                    />

                    {/* Right side icons */}
                    <div className="flex items-center gap-0.5">
                      {input.trim() ? (
                        <motion.button
                          id="chat-send-btn"
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          onClick={sendMessage}
                          disabled={!input.trim() || isLoading}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-white transition-transform hover:scale-105 disabled:opacity-50"
                          style={{
                            background: isPredictionMode
                              ? "linear-gradient(135deg, #7c3aed, #a855f7)"
                              : "linear-gradient(135deg, #4A90D9, #6366f1)",
                          }}
                        >
                          {isLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className="h-[15px] w-[15px]" />
                          )}
                        </motion.button>
                      ) : (
                        <>
                          <button
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/35 transition-colors hover:bg-white/[0.06] hover:text-white/60"
                            aria-label="Attach"
                          >
                            <Paperclip className="h-[18px] w-[18px]" />
                          </button>
                          <button
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/35 transition-colors hover:bg-white/[0.06] hover:text-white/60"
                            aria-label="Voice"
                          >
                            <Mic className="h-[18px] w-[18px]" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ──── CSS Animations & Scrollbar ──── */}
      <style jsx global>{`
        .freshiby-chat-scroll::-webkit-scrollbar {
          width: 4px;
        }
        .freshiby-chat-scroll::-webkit-scrollbar-track {
          background: transparent;
        }
        .freshiby-chat-scroll::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.08);
          border-radius: 4px;
        }
        .freshiby-chat-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.15);
        }
      `}</style>
    </>
  );
}
