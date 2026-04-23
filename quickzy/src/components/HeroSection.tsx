"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronLeft, ChevronRight, Clock3, Sparkles } from "lucide-react";
 
const heroSlides = [
  {
    src: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=1400&q=80",
    alt: "Fresh vegetables in a grocery bag",
    eyebrow: "Seasonal edit",
    title: "Peak-season produce for cleaner weekly shops",
    description:
      "A sharper mix of greens, citrus, dairy, and pantry essentials chosen for quicker decision-making and fresher arrival windows.",
    badge: "Picked before sunrise",
  },
  {
    src: "https://images.unsplash.com/photo-1610348725531-843dff563e2c?auto=format&fit=crop&w=1400&q=80",
    alt: "Organic produce and fruits on a kitchen counter",
    eyebrow: "Chef's shortlist",
    title: "Balanced staples with a more polished market feel",
    description:
      "Move from herbs to breakfast basics in one flow, with curated suggestions, calmer pacing, and live inventory confidence.",
    badge: "Curated for same-day baskets",
  },
  {
    src: "https://images.unsplash.com/photo-1579113800032-c38bd7635818?auto=format&fit=crop&w=1400&q=80",
    alt: "Healthy grocery essentials and greens",
    eyebrow: "Quick replenishment",
    title: "Smart restocks without the rushed supermarket noise",
    description:
      "Repeat orders feel lighter, substitutions stay predictable, and delivery timing stays visible all the way to the doorstep.",
    badge: "Trusted by repeat customers",
  },
];

const proofPoints = [
  { value: "15k+", label: "Weekly baskets fulfilled with premium-first picks" },
  { value: "28 min", label: "Average delivery window across priority city zones" },
  { value: "4.9/5", label: "Freshness score from returning Freshiby customers" },
];

const experienceNotes = [
  "Same-day priority windows",
  "Fresh-first curation",
  "Live stock confidence",
];

const HeroSection: React.FC = () => {
  const router = useRouter();
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
   
  

  useEffect(() => {
    if (isHovered) return;

    const timer = window.setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
    }, 5600);

    return () => window.clearInterval(timer);
  }, [isHovered]);

  const goToPrev = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  }, []);

  const goToNext = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
  }, []);

  const scrollToCategories = useCallback(() => {
    const target = document.getElementById("explore-categories");
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const activeSlide = heroSlides[currentSlide];
  const slideIndex = String(currentSlide + 1).padStart(2, "0");
  const totalSlides = String(heroSlides.length).padStart(2, "0");

  return (
    <>
      <section
        className="relative overflow-hidden pb-6 pt-6 text-[var(--freshiby-text)] sm:pb-8 sm:pt-8 lg:pb-10 lg:pt-10"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {heroSlides.map((slide, index) => (
            <div
              key={`${slide.src}-ambient`}
              className="absolute inset-[-4%]"
              style={{
                backgroundImage: `url(${slide.src})`,
                backgroundPosition: "center",
                backgroundSize: "cover",
                opacity: currentSlide === index ? 0.56 : 0,
                transform: currentSlide === index ? "scale(1.03)" : "scale(1.08)",
                filter: "blur(4px) saturate(1.02) contrast(0.96)",
                transition:
                  "opacity 900ms cubic-bezier(0.22, 1, 0.36, 1), transform 7s cubic-bezier(0.22, 1, 0.36, 1)",
              }}
              aria-hidden="true"
            />
          ))}
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(15,26,15,0.44)_0%,rgba(15,26,15,0.84)_44%,rgba(15,26,15,0.94)_100%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_18%,rgba(245,114,10,0.14),transparent_28%),radial-gradient(circle_at_78%_14%,rgba(34,197,94,0.08),transparent_24%)]" />
          <div className="heroAura absolute left-[7%] top-[6%] h-72 w-72 rounded-full bg-[rgba(245,114,10,0.14)] blur-3xl" />
          <div
            className="heroAura absolute right-[8%] top-[10%] h-80 w-80 rounded-full bg-[rgba(34,197,94,0.1)] blur-3xl"
            style={{ animationDelay: "1.6s" }}
          />
          <div
            className="heroAura absolute bottom-[8%] left-[36%] h-64 w-64 rounded-full bg-white/8 blur-3xl"
            style={{ animationDelay: "3.1s" }}
          />
        </div>

        <div className="w-full px-2 sm:px-4 lg:px-4 xl:px-5">
          <div className="relative overflow-hidden rounded-[2.5rem] border border-[var(--freshiby-border)] bg-[linear-gradient(145deg,rgba(28,43,28,0.94)_0%,rgba(15,26,15,0.96)_58%,rgba(18,32,18,0.98)_100%)] shadow-[0_45px_120px_-60px_rgba(0,0,0,0.42)] backdrop-blur-[12px]">
            {heroSlides.map((slide, index) => (
              <div
                key={`${slide.src}-shell`}
                className="absolute inset-0"
                style={{
                  backgroundImage: `url(${slide.src})`,
                  backgroundPosition: "center",
                  backgroundSize: "cover",
                  opacity: currentSlide === index ? 0.32 : 0,
                  transform: currentSlide === index ? "scale(1.015)" : "scale(1.04)",
                  transition:
                    "opacity 900ms cubic-bezier(0.22, 1, 0.36, 1), transform 6.5s cubic-bezier(0.22, 1, 0.36, 1)",
                }}
                aria-hidden="true"
              />
            ))}
            <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(15,26,15,0.96)_0%,rgba(15,26,15,0.92)_42%,rgba(15,26,15,0.48)_72%,rgba(15,26,15,0.78)_100%)]" />
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(245,114,10,0.28)] to-transparent" />
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(245,114,10,0.12),transparent_32%),radial-gradient(circle_at_82%_18%,rgba(34,197,94,0.08),transparent_34%),radial-gradient(circle_at_bottom_right,rgba(255,255,255,0.08),transparent_28%)]" />
            <div className="pointer-events-none absolute inset-0 opacity-40 [mask-image:linear-gradient(180deg,rgba(0,0,0,0.85),transparent_100%)]">
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage:
                    "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
                  backgroundSize: "108px 108px",
                }}
              />
            </div>

            <div className="relative grid gap-10 px-5 py-8 sm:px-6 sm:py-10 lg:min-h-[78vh] lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:px-9 lg:py-14 xl:px-10">
              <div className="max-w-2xl">
                <div
                  className="inline-flex items-center gap-2 rounded-full border border-[rgba(245,114,10,0.2)] bg-[rgba(245,114,10,0.08)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.28em] text-[#FBBF24] shadow-[0_14px_30px_-22px_rgba(0,0,0,0.22)] backdrop-blur-xl"
                  style={{ animation: "fadeUp 700ms cubic-bezier(0.22, 1, 0.36, 1) both" }}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#FBBF24]" />
                  Premium market mode
                </div>

                <div className="mt-8 space-y-6 sm:mt-10">
                  <h1
                    className="freshiby-display max-w-xl text-4xl font-bold leading-[0.94] tracking-[-0.06em] text-white sm:text-5xl md:text-6xl lg:text-[4.75rem]"
                    style={{ animation: "fadeUp 800ms cubic-bezier(0.22, 1, 0.36, 1) 80ms both" }}
                  >
                    Premium grocery delivery,
                    <span className="mt-2 inline-block rounded-[18px] bg-[rgba(245,114,10,0.18)] px-3 py-1.5 text-[#FBBF24]">
                      distilled into one calm interface.
                    </span>
                  </h1>

                  <p
                    className="max-w-xl text-sm leading-7 text-[var(--freshiby-text-muted)] sm:text-base sm:leading-8 md:text-lg"
                    style={{ animation: "fadeUp 860ms cubic-bezier(0.22, 1, 0.36, 1) 160ms both" }}
                  >
                    Freshiby turns weekly shopping into a sharper ritual with curated assortments,
                    cleaner timing, and a more polished path from discovery to doorstep.
                  </p>

                  <div
                    className="flex flex-col gap-3 sm:flex-row sm:flex-wrap"
                    style={{ animation: "fadeUp 920ms cubic-bezier(0.22, 1, 0.36, 1) 240ms both" }}
                  >
                    <button
                      type="button"
                      onClick={scrollToCategories}
                      className="group inline-flex h-14 items-center justify-center gap-2 rounded-full bg-[linear-gradient(135deg,#22C55E_0%,#16A34A_100%)] px-7 py-3.5 text-[15px] font-medium text-white shadow-[0_20px_40px_-24px_rgba(34,197,94,0.34)] transition-all duration-300 hover:-translate-y-0.5"
                    >
                      Shop curated aisles
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                    </button>

                    <button
                      type="button"
                      onClick={() => router.push("/demand")}
                      className="group inline-flex h-14 items-center justify-center gap-2 rounded-full border border-white/16 bg-white/8 px-6 py-3.5 text-[15px] font-medium text-white backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/12"
                    >
                      Open FreshPulse
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                    </button>
                  </div>

                  <div
                    className="flex flex-wrap gap-2 pt-1"
                    style={{ animation: "fadeUp 980ms cubic-bezier(0.22, 1, 0.36, 1) 320ms both" }}
                  >
                    {experienceNotes.map((note) => (
                      <span
                        key={note}
                        className="inline-flex items-center rounded-full border border-white/10 bg-white/6 px-3.5 py-2 text-[11px] font-medium tracking-[0.08em] text-[var(--freshiby-text-secondary)] shadow-[0_12px_24px_-20px_rgba(0,0,0,0.18)] backdrop-blur-xl"
                      >
                        {note}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div
                className="relative mx-auto w-full max-w-[35rem] lg:ml-auto"
                style={{ animation: "fadeUp 980ms cubic-bezier(0.22, 1, 0.36, 1) 140ms both" }}
              >
                <div className="absolute -left-6 top-10 hidden h-24 w-24 rounded-full bg-amber-400/10 blur-3xl sm:block" />
                <div className="absolute -right-6 bottom-10 hidden h-28 w-28 rounded-full bg-emerald-400/10 blur-3xl sm:block" />

                <div className="relative rounded-[2rem] border border-white/10 bg-white/6 p-3 shadow-[0_30px_80px_-44px_rgba(0,0,0,0.34)]">
                  <div className="relative overflow-hidden rounded-[1.6rem] border border-white/10">
                    <div className="relative aspect-[4/5] bg-[#102010] sm:aspect-[4/4.7]">
                      {heroSlides.map((slide, index) => (
                        <div
                          key={slide.src}
                          className="absolute inset-0"
                          style={{
                            backgroundImage: `url(${slide.src})`,
                            backgroundPosition: "center",
                            backgroundSize: "cover",
                            opacity: currentSlide === index ? 1 : 0,
                            transform: currentSlide === index ? "scale(1.02)" : "scale(1.08)",
                            transition:
                              "opacity 900ms cubic-bezier(0.22, 1, 0.36, 1), transform 6.5s cubic-bezier(0.22, 1, 0.36, 1)",
                          }}
                          aria-hidden="true"
                        />
                      ))}

                      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.02)_0%,rgba(255,255,255,0.02)_26%,rgba(15,26,15,0.52)_72%,rgba(15,26,15,0.82)_100%)]" />
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(245,114,10,0.18),transparent_34%),radial-gradient(circle_at_80%_16%,rgba(34,197,94,0.14),transparent_28%)]" />

                      <div className="absolute left-4 top-4 z-10 inline-flex items-center gap-2 rounded-full border border-white/14 bg-black/22 px-3 py-2 text-xs font-medium text-white backdrop-blur-xl">
                        <Clock3 className="h-3.5 w-3.5 text-[#FBBF24]" />
                        Next slot in {proofPoints[1].value}
                      </div>

                      <div className="absolute right-4 top-4 z-10 rounded-full border border-white/14 bg-black/22 px-3 py-2 text-[11px] font-semibold tracking-[0.22em] text-white/80 backdrop-blur-xl">
                        {slideIndex} / {totalSlides}
                      </div>

                      <div className="absolute inset-x-4 bottom-4 z-10">
                        <div className="rounded-[1.45rem] border border-white/14 bg-[rgba(15,26,15,0.62)] p-4 backdrop-blur-2xl sm:p-5">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#FBBF24]">
                            {activeSlide.eyebrow}
                          </p>
                          <h2 className="freshiby-display mt-3 max-w-md text-2xl font-semibold leading-tight tracking-[-0.03em] text-white sm:text-[2rem]">
                            {activeSlide.title}
                          </h2>
                          <p className="mt-3 max-w-lg text-sm leading-6 text-white/72 sm:text-[0.95rem]">
                            {activeSlide.description}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-col gap-4 rounded-[1.35rem] border border-white/10 bg-white/6 px-4 py-3 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#FBBF24]">
                        {activeSlide.badge}
                      </p>
                      <p className="mt-1 truncate text-sm font-medium text-white">
                        Fresh-first assortment with quieter, faster decisions.
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <div className="flex items-center gap-1.5">
                        {heroSlides.map((slide, index) => (
                          <button
                            key={slide.title}
                            type="button"
                            onClick={() => setCurrentSlide(index)}
                            className={`h-2 rounded-full transition-all duration-500 ${
                              currentSlide === index
                                ? "w-10 bg-[#22C55E]"
                                : "w-[0.55rem] bg-white/18"
                            }`}
                            aria-label={`Go to slide ${index + 1}`}
                          />
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={goToPrev}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/6 text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10"
                          aria-label="Previous slide"
                        >
                          <ChevronLeft className="h-5 w-5" />
                        </button>
                        <button
                          type="button"
                          onClick={goToNext}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/6 text-white transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10"
                          aria-label="Next slide"
                        >
                          <ChevronRight className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative border-t border-[var(--freshiby-border)]">
              <div className="grid gap-4 px-5 py-5 sm:grid-cols-3 sm:px-6 lg:px-9 xl:px-10">
                {proofPoints.map((point, index) => (
                  <div
                    key={point.label}
                    className={index === 0 ? "" : "sm:border-l sm:border-[var(--freshiby-border)] sm:pl-6"}
                  >
                    <p className="freshiby-display text-2xl font-semibold tracking-[-0.04em] text-white sm:text-[2rem]">
                      {point.value}
                    </p>
                    <p className="mt-1 max-w-[18rem] text-sm leading-6 text-[var(--freshiby-text-muted)]">
                      {point.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <style jsx>{`
        @keyframes fadeUp {
          from {
            opacity: 0;
            transform: translateY(24px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes driftGlow {
          0%,
          100% {
            transform: translate3d(0, 0, 0) scale(1);
          }
          50% {
            transform: translate3d(0, -14px, 0) scale(1.05);
          }
        }

        .heroAura {
          animation: driftGlow 11s ease-in-out infinite;
        }
      `}</style>
    </>
  );
};

export default HeroSection;
