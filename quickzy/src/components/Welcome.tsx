'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { DEFAULT_AUTH_BACKGROUND, useBackgroundUrl } from '@/lib/backgroundConfig';
import { getBlurDataURL } from '@/lib/image';

/* ───────────────────── Data ───────────────────── */
const vegetables = [
  {
    name: 'Tomato',
    subtitle: 'FRESH VEGETABLE',
    description:
      'Sun-ripened, bursting with flavour. Our hand-picked tomatoes are harvested at peak freshness and delivered straight from the farm to your kitchen.',
    image: '/vegetables/tomato.png',
    color: '#ff4d4d',
    glowColor: 'rgba(255, 77, 77, 0.35)',
  },
  {
    name: 'Carrot',
    subtitle: 'FRESH VEGETABLE',
    description:
      'Crisp, sweet, and packed with nutrients. Our organic carrots are hand-selected from trusted farms, delivering the finest quality with every bite.',
    image: '/vegetables/carrot.png',
    color: '#ff8c00',
    glowColor: 'rgba(255, 140, 0, 0.35)',
  },
  {
    name: 'Broccoli',
    subtitle: 'FRESH VEGETABLE',
    description:
      'Garden-fresh florets, rich in vitamins and antioxidants. Carefully picked to ensure the perfect crunch and vibrant green colour in every serving.',
    image: '/vegetables/broccoli.png',
    color: '#22c55e',
    glowColor: 'rgba(34, 197, 94, 0.35)',
  },
];

const particleConfig = Array.from({ length: 35 }, (_, i) => ({
  id: i,
  x: (i * 17 + 13) % 100,
  y: (i * 29 + 7) % 100,
  size: (i % 3) + 1,
  duration: 16 + (i % 8) * 3,
  delay: (i % 5) * 2,
  opacity: 0.14 + (i % 4) * 0.08,
}));

/* ───────────────── Floating particles ─────────────── */
function Particles({ dimmed = false }: { dimmed?: boolean }) {
  return (
    <div className={`particles-container ${dimmed ? 'particles-dimmed' : ''}`}>
      {particleConfig.map((p) => (
        <div
          key={p.id}
          className="particle"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: `${p.size}px`,
            height: `${p.size}px`,
            opacity: p.opacity,
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

/* ───────────────── Vegetable 3D Visual ─────────────── */
function VegetableOrb({
  src,
  alt,
  glowColor,
  size = 420,
  priority = false,
}: {
  src: string;
  alt: string;
  glowColor: string;
  size?: number;
  priority?: boolean;
}) {
  return (
    <div className="veg-orb-wrap" style={{ width: size, height: size }}>
      <div
        className="veg-orb-glow"
        style={{
          background: `radial-gradient(circle, ${glowColor} 0%, transparent 70%)`,
        }}
      />
      <div className="veg-orb-rotate">
        <Image
          src={src}
          alt={alt}
          width={size}
          height={size}
          className="veg-orb-img"
          draggable={false}
          priority={priority}
          sizes={`(max-width: 768px) 72vw, ${size}px`}
          placeholder="blur"
          blurDataURL={getBlurDataURL('#102018')}
        />
      </div>
      <div className="veg-orb-reflection" />
    </div>
  );
}

/* ═══════════════════ MAIN COMPONENT ═══════════════════ */
export default function Welcome() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeSection, setActiveSection] = useState(0);
  const { backgroundUrl } = useBackgroundUrl();

  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof window === 'undefined') return;

    let frameId: number | null = null;
    let nextX = 0;
    let nextY = 0;

    const applyMousePosition = () => {
      frameId = null;
      root.style.setProperty('--mouse-x', String(nextX));
      root.style.setProperty('--mouse-y', String(nextY));
    };

    const handleMouseMove = (event: MouseEvent) => {
      nextX = (event.clientX / window.innerWidth - 0.5) * 30;
      nextY = (event.clientY / window.innerHeight - 0.5) * 30;

      if (frameId != null) return;
      frameId = window.requestAnimationFrame(applyMousePosition);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (frameId != null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, []);

  useEffect(() => {
    const container = document.querySelector('.snap-container');
    if (!container) return;
    const sections = container.querySelectorAll('.snap-section');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute('data-index'));
            setActiveSection(idx);
          }
        });
      },
      { threshold: 0.55, root: container }
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, []);

  const fadeUp = {
    hidden: { opacity: 0, y: 60 },
    visible: (i: number) => ({
      opacity: 1,
      y: 0,
      transition: { delay: i * 0.12, duration: 0.8, ease: 'easeOut' as const },
    }),
  };

  const landingBackgroundStyle = backgroundUrl
    ? {
        backgroundImage: `url(${backgroundUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : {
        backgroundImage: DEFAULT_AUTH_BACKGROUND,
      };

  return (
    <div className="freshiby-landing" ref={containerRef}>
      {/* Background */}
      <div className="landing-bg">
        <div className="bg-base-layer" style={landingBackgroundStyle} />
        <div className={`bg-overlay-layer ${backgroundUrl ? 'with-image' : 'with-gradient'}`} />
        <Particles dimmed={Boolean(backgroundUrl)} />
      </div>

      {/* Scroll-snap container */}
      <div className="snap-container">
        {/* HERO SECTION */}
        <section className="snap-section hero-section" data-index={0}>
          <div className="hero-glass-card">
            <div className="hero-content">
              {/* Left side */}
              <div className="hero-left">
                <motion.p
                  className="hero-eyebrow"
                  custom={0}
                  variants={fadeUp}
                  initial="hidden"
                  animate="visible"
                >
                  Premium Farm Delivery
                </motion.p>
                <motion.h1
                  className="hero-title"
                  custom={1}
                  variants={fadeUp}
                  initial="hidden"
                  animate="visible"
                >
                  <span className="hero-title-line1">FARM FRESH</span>
                  <span className="hero-title-line2">VEGETABLES</span>
                </motion.h1>
                <motion.p
                  className="hero-desc"
                  custom={2}
                  variants={fadeUp}
                  initial="hidden"
                  animate="visible"
                >
                  Experience the finest hand-picked vegetables delivered instantly to your doorstep.
                  Freshiby brings the farm to your kitchen with premium quality produce.
                </motion.p>
                <motion.div
                  className="hero-buttons"
                  custom={3}
                  variants={fadeUp}
                  initial="hidden"
                  animate="visible"
                >
                  <Link href="/register" className="btn-primary">
                    Shop Now
                  </Link>
                  <a href="#tomato" className="btn-secondary">
                    Explore
                  </a>
                </motion.div>
              </div>

              {/* Right side - 3D vegetable */}
              <motion.div
                className="hero-right"
                initial={{ opacity: 0, scale: 0.8, x: 80 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                transition={{ duration: 1.2, ease: 'easeOut', delay: 0.3 }}
              >
                <div className="orb-parallax orb-parallax-strong">
                  <VegetableOrb
                    src="/vegetables/tomato.png"
                    alt="Tomato"
                    glowColor="rgba(34, 197, 94, 0.3)"
                    size={460}
                    priority
                  />
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* VEGETABLE SHOWCASE SECTIONS */}
        {vegetables.map((veg, idx) => (
          <section
            key={veg.name}
            id={veg.name.toLowerCase()}
            className="snap-section veg-section"
            data-index={idx + 1}
          >
            <div className={`veg-section-inner ${idx % 2 !== 0 ? 'reversed' : ''}`}>
              <motion.div
                className="veg-text-block"
                initial={{ opacity: 0, x: idx % 2 === 0 ? -80 : 80 }}
                whileInView={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.9, ease: 'easeOut' }}
                viewport={{ once: false, amount: 0.5 }}
              >
                <p className="veg-subtitle">{veg.subtitle}</p>
                <h2 className="veg-name" style={{ color: veg.color }}>
                  {veg.name}
                </h2>
                <p className="veg-desc">{veg.description}</p>
                <Link href="/signin" className="btn-primary veg-cta">
                  Add to Cart
                </Link>
              </motion.div>

              <motion.div
                className="veg-visual"
                initial={{
                  opacity: 0,
                  x: idx % 2 === 0 ? 200 : -200,
                  scale: 0.7,
                }}
                whileInView={{ opacity: 1, x: 0, scale: 1 }}
                transition={{ duration: 1.1, ease: 'easeOut' }}
                viewport={{ once: false, amount: 0.4 }}
              >
                <div className="orb-parallax orb-parallax-soft">
                  <VegetableOrb
                    src={veg.image}
                    alt={veg.name}
                    glowColor={veg.glowColor}
                    size={520}
                  />
                </div>
              </motion.div>
            </div>
          </section>
        ))}
      </div>

      {/* Section indicator dots */}
      <div className="section-dots">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`dot ${activeSection === i ? 'active' : ''}`}
            onClick={() => {
              const el = document.querySelector(`[data-index="${i}"]`);
              el?.scrollIntoView({ behavior: 'smooth' });
            }}
          />
        ))}
      </div>

      {/* ═══════ STYLES ═══════ */}
      <style jsx global>{`
        .freshiby-landing {
          --green-glow: #22c55e;
          --dark-bg: #040a08;
          --mouse-x: 0;
          --mouse-y: 0;
          font-family: "Segoe UI", "Trebuchet MS", sans-serif;
          background: var(--dark-bg);
          color: #fff;
          overflow-x: hidden;
          position: relative;
        }

        /* ── Background ── */
        .landing-bg {
          position: fixed;
          inset: 0;
          z-index: 0;
          pointer-events: none;
        }

        .bg-base-layer {
          position: absolute;
          inset: 0;
          background-position: center;
          background-repeat: no-repeat;
          background-size: cover;
        }

        .bg-overlay-layer {
          position: absolute;
          inset: 0;
          background:
            radial-gradient(ellipse at 20% 0%, rgba(34, 197, 94, 0.14) 0%, transparent 50%),
            radial-gradient(ellipse at 80% 20%, rgba(16, 185, 129, 0.1) 0%, transparent 45%),
            radial-gradient(ellipse at 50% 80%, rgba(6, 78, 59, 0.18) 0%, transparent 50%),
            linear-gradient(180deg, rgba(4, 10, 8, 0.82) 0%, rgba(6, 18, 16, 0.72) 40%, rgba(3, 8, 6, 0.9) 100%);
        }

        .orb-parallax {
          will-change: transform;
          transition: transform 180ms linear;
        }

        .orb-parallax-strong {
          transform: translate(calc(var(--mouse-x) * 0.4px), calc(var(--mouse-y) * 0.4px));
        }

        .orb-parallax-soft {
          transform: translate(calc(var(--mouse-x) * 0.2px), calc(var(--mouse-y) * 0.2px));
        }

        .bg-overlay-layer.with-gradient {
          background:
            radial-gradient(ellipse at 20% 0%, rgba(34, 197, 94, 0.14) 0%, transparent 50%),
            radial-gradient(ellipse at 80% 20%, rgba(16, 185, 129, 0.1) 0%, transparent 45%),
            radial-gradient(ellipse at 50% 80%, rgba(6, 78, 59, 0.18) 0%, transparent 50%),
            linear-gradient(180deg, rgba(4, 10, 8, 0.76) 0%, rgba(6, 18, 16, 0.7) 40%, rgba(3, 8, 6, 0.88) 100%);
        }

        .bg-overlay-layer.with-image {
          background:
            radial-gradient(ellipse at 20% 0%, rgba(34, 197, 94, 0.05) 0%, transparent 45%),
            radial-gradient(ellipse at 80% 20%, rgba(16, 185, 129, 0.04) 0%, transparent 42%),
            radial-gradient(ellipse at 50% 80%, rgba(6, 78, 59, 0.04) 0%, transparent 46%),
            linear-gradient(180deg, rgba(4, 10, 8, 0.12) 0%, rgba(6, 18, 16, 0.08) 40%, rgba(3, 8, 6, 0.18) 100%);
        }

        /* ── Particles ── */
        .particles-container {
          position: absolute;
          inset: 0;
          overflow: hidden;
        }

        .particles-container.particles-dimmed {
          opacity: 0.6;
        }

        .particle {
          position: absolute;
          background: radial-gradient(circle, rgba(34, 197, 94, 0.8) 0%, rgba(34, 197, 94, 0) 70%);
          border-radius: 50%;
          animation: floatParticle linear infinite;
        }

        @keyframes floatParticle {
          0%, 100% { transform: translate(0, 0) scale(1); }
          25% { transform: translate(30px, -40px) scale(1.2); }
          50% { transform: translate(-20px, -80px) scale(0.8); }
          75% { transform: translate(40px, -30px) scale(1.1); }
        }


        /* ── Scroll-snap ── */
        .snap-container {
          position: relative;
          z-index: 1;
          scroll-snap-type: y mandatory;
          overflow-y: auto;
          height: 100vh;
          scroll-behavior: smooth;
        }

        .snap-section {
          scroll-snap-align: start;
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          padding: 6rem 3rem 3rem;
        }

        /* ── Hero glassmorphism card ── */
        .hero-glass-card {
          max-width: 1300px;
          width: 100%;
          border-radius: 2rem;
          background: rgba(10, 25, 18, 0.45);
          backdrop-filter: blur(40px) saturate(180%);
          -webkit-backdrop-filter: blur(40px) saturate(180%);
          border: 1px solid rgba(34, 197, 94, 0.12);
          box-shadow:
            0 0 80px rgba(34, 197, 94, 0.08),
            0 40px 100px -20px rgba(0, 0, 0, 0.6),
            inset 0 1px 0 rgba(255, 255, 255, 0.05);
          padding: 4rem;
          position: relative;
          overflow: hidden;
        }

        .hero-glass-card::before {
          content: '';
          position: absolute;
          top: -50%;
          left: -50%;
          width: 200%;
          height: 200%;
          background: radial-gradient(circle at 30% 40%, rgba(34, 197, 94, 0.04) 0%, transparent 50%);
          pointer-events: none;
        }

        .hero-content {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 3rem;
          align-items: center;
          position: relative;
          z-index: 2;
        }

        .hero-left {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }

        .hero-eyebrow {
          font-size: 0.8rem;
          letter-spacing: 0.25em;
          text-transform: uppercase;
          color: rgba(134, 239, 172, 0.8);
          font-weight: 600;
        }

        .hero-title {
          font-family: Georgia, "Times New Roman", serif;
          line-height: 0.95;
          letter-spacing: -0.03em;
        }

        .hero-title-line1 {
          display: block;
          font-size: clamp(2.5rem, 5vw, 4.5rem);
          font-weight: 800;
          color: #fff;
        }

        .hero-title-line2 {
          display: block;
          font-size: clamp(3rem, 6vw, 5.5rem);
          font-weight: 900;
          background: linear-gradient(135deg, #22c55e, #86efac, #4ade80);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }

        .hero-desc {
          font-size: 1rem;
          line-height: 1.8;
          color: rgba(255, 255, 255, 0.55);
          max-width: 440px;
        }

        .hero-buttons {
          display: flex;
          gap: 1rem;
          margin-top: 0.5rem;
        }

        /* ── Buttons ── */
        .btn-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0.8rem 2.2rem;
          border-radius: 999px;
          background: #fff;
          color: #040a08;
          font-size: 0.9rem;
          font-weight: 600;
          text-decoration: none;
          border: none;
          cursor: pointer;
          transition: all 0.35s ease;
          box-shadow: 0 0 0 0 rgba(34, 197, 94, 0);
        }

        .btn-primary:hover {
          background: #f0fdf4;
          box-shadow: 0 0 30px rgba(34, 197, 94, 0.35), 0 0 60px rgba(34, 197, 94, 0.15);
          transform: translateY(-2px);
        }

        .btn-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 0.8rem 2.2rem;
          border-radius: 999px;
          background: transparent;
          color: rgba(255, 255, 255, 0.8);
          font-size: 0.9rem;
          font-weight: 500;
          text-decoration: none;
          border: 1px solid rgba(255, 255, 255, 0.2);
          cursor: pointer;
          transition: all 0.35s ease;
        }

        .btn-secondary:hover {
          border-color: rgba(34, 197, 94, 0.5);
          color: #fff;
          background: rgba(34, 197, 94, 0.08);
          box-shadow: 0 0 25px rgba(34, 197, 94, 0.15);
        }

        .hero-right {
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.15s ease-out;
        }

        /* ── Vegetable Orb ── */
        .veg-orb-wrap {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .veg-orb-glow {
          position: absolute;
          inset: -25%;
          border-radius: 50%;
          animation: pulseGlow 4s ease-in-out infinite;
          pointer-events: none;
        }

        @keyframes pulseGlow {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 0.8; transform: scale(1.1); }
        }

        .veg-orb-rotate {
          animation: slowFloat 6s ease-in-out infinite;
          filter: drop-shadow(0 0 40px rgba(34, 197, 94, 0.25));
        }

        @keyframes slowFloat {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-15px) rotate(3deg); }
        }

        .veg-orb-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          pointer-events: none;
        }

        .veg-orb-reflection {
          position: absolute;
          top: 10%;
          left: 15%;
          width: 40%;
          height: 30%;
          background: linear-gradient(135deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0) 100%);
          border-radius: 50%;
          pointer-events: none;
          animation: slowFloat 6s ease-in-out infinite;
        }

        /* ── Vegetable Sections ── */
        .veg-section-inner {
          max-width: 1300px;
          width: 100%;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 4rem;
          align-items: center;
        }

        .veg-section-inner.reversed {
          direction: rtl;
        }

        .veg-section-inner.reversed > * {
          direction: ltr;
        }

        .veg-text-block {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }

        .veg-subtitle {
          font-size: 0.7rem;
          letter-spacing: 0.35em;
          text-transform: uppercase;
          color: rgba(134, 239, 172, 0.6);
          font-weight: 600;
        }

        .veg-name {
          font-family: Georgia, "Times New Roman", serif;
          font-size: clamp(3rem, 7vw, 6rem);
          font-weight: 900;
          line-height: 0.9;
          letter-spacing: -0.03em;
        }

        .veg-desc {
          font-size: 1rem;
          line-height: 1.8;
          color: rgba(255, 255, 255, 0.5);
          max-width: 420px;
        }

        .veg-cta {
          width: fit-content;
          margin-top: 0.5rem;
        }

        .veg-visual {
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.15s ease-out;
        }

        /* ── Section dots ── */
        .section-dots {
          position: fixed;
          right: 2rem;
          top: 50%;
          transform: translateY(-50%);
          z-index: 50;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
        }

        .dot {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.2);
          cursor: pointer;
          transition: all 0.4s ease;
          border: 1px solid rgba(255, 255, 255, 0.1);
        }

        .dot.active {
          background: var(--green-glow);
          box-shadow: 0 0 12px rgba(34, 197, 94, 0.6);
          transform: scale(1.3);
        }

        .dot:hover {
          background: rgba(34, 197, 94, 0.5);
          transform: scale(1.2);
        }

        /* ── Responsive ── */
        @media (max-width: 1024px) {
          .hero-content {
            grid-template-columns: 1fr;
            text-align: center;
          }
          .hero-left { align-items: center; }
          .hero-desc { max-width: 100%; }
          .hero-buttons { justify-content: center; }
          .hero-right { order: -1; }
          .hero-glass-card { padding: 2.5rem 2rem; }
          .veg-section-inner {
            grid-template-columns: 1fr;
            text-align: center;
            gap: 2rem;
          }
          .veg-section-inner.reversed { direction: ltr; }
          .veg-text-block { align-items: center; }
          .veg-desc { max-width: 100%; }
          .veg-visual { order: -1; }
          .snap-section { padding: 5rem 1.5rem 2rem; }
          .section-dots { right: 1rem; }
        }

        @media (max-width: 640px) {
          .hero-glass-card { padding: 2rem 1.25rem; }
          .hero-title-line1 { font-size: 2rem; }
          .hero-title-line2 { font-size: 2.5rem; }
          .veg-name { font-size: 2.5rem; }
          .freshiby-nav { padding: 0 0.75rem; height: 60px; }
          .nav-logo-text { font-size: 1.4rem; }
          .nav-signin-btn { display: none; }
        }
      `}</style>
    </div>
  );
}



