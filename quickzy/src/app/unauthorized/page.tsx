// unauthorized/page.tsx
"use client";

import React from "react";

// Pre-generated deterministic strings to avoid hydration mismatch from Math.random()
const logLines = [
  "a7f3b2c9d1e4", "x9k2m5p8q1w3", "h4j7n0s3v6y9", "c1f4i7l0o3r6",
  "b8e1h4k7n0q3", "d5g8j1m4p7s0", "z2c5f8i1l4o7", "w9b2e5h8k1n4",
  "t6w9z2c5f8i1", "q3t6w9z2c5f8", "m0p3s6v9y2b5", "j7m0p3s6v9y2",
  "g4j7m0p3s6v9", "d1g4j7m0p3s6", "a8d1g4j7m0p3", "x5a8d1g4j7m0",
  "u2x5a8d1g4j7", "r9u2x5a8d1g4", "o6r9u2x5a8d1", "l3o6r9u2x5a8",
  "i0l3o6r9u2x5", "f7i0l3o6r9u2", "c4f7i0l3o6r9", "z1c4f7i0l3o6",
  "w8z1c4f7i0l3", "t5w8z1c4f7i0", "q2t5w8z1c4f7", "n9q2t5w8z1c4",
  "k6n9q2t5w8z1", "h3k6n9q2t5w8", "e0h3k6n9q2t5", "b7e0h3k6n9q2",
  "y4b7e0h3k6n9", "v1y4b7e0h3k6", "s8v1y4b7e0h3", "p5s8v1y4b7e0",
  "m2p5s8v1y4b7", "j9m2p5s8v1y4", "g6j9m2p5s8v1", "d3g6j9m2p5s8",
  "a0d3g6j9m2p5", "x7a0d3g6j9m2", "u4x7a0d3g6j9", "r1u4x7a0d3g6",
  "o8r1u4x7a0d3", "l5o8r1u4x7a0", "i2l5o8r1u4x7", "f9i2l5o8r1u4",
  "c6f9i2l5o8r1", "z3c6f9i2l5o8"
];

const UnauthorizedPage: React.FC = () => {
  return (
    <div className="relative min-h-screen flex items-center justify-center bg-black text-white overflow-hidden">
      {/* Background Effects */}
      <div className="absolute inset-0">
        {/* Scan lines */}
        <div className="w-full h-full bg-[linear-gradient(to_bottom,#ff000020_1px,transparent_1px)] bg-[size:4px_4px] opacity-20"></div>
        {/* Floating red panels */}
        <div className="absolute top-10 left-0 w-1/3 h-24 bg-red-900/40 animate-pulse"></div>
        <div className="absolute bottom-20 right-0 w-1/4 h-32 bg-red-800/30 animate-pulse"></div>
        {/* Deterministic log lines */}
        <div className="absolute inset-0 text-red-600/40 text-xs font-mono animate-scroll">
          {logLines.map((code, i) => (
            <div key={i} className="whitespace-nowrap">
              {code}
            </div>
          ))}
        </div>
      </div>

      {/* Center Alert Box */}
      <div className="relative z-10 max-w-2xl w-full p-12 rounded-md border-2 border-red-600 shadow-[0_0_20px_#ff0000]">
        <div className="border border-white p-8 text-center">
          <h1 className="text-3xl font-bold font-mono uppercase tracking-widest text-white animate-flicker">
            *** ALERT *** ALERT *** ALERT ***
          </h1>
          <h2 className="text-5xl font-bold font-mono uppercase tracking-widest text-white mt-6 animate-glitch">
            Unauthorized Access
          </h2>
          <h1 className="text-3xl font-bold font-mono uppercase tracking-widest text-white mt-6 animate-flicker">
            *** ALERT *** ALERT *** ALERT ***
          </h1>
        </div>
      </div>

      {/* CSS Animations */}
      <style jsx>{`
        @keyframes flicker {
          0%, 19%, 21%, 23%, 25%, 54%, 56%, 100% {
            opacity: 1;
          }
          20%, 24%, 55% {
            opacity: 0.4;
          }
        }
        .animate-flicker {
          animation: flicker 2s infinite;
        }
        @keyframes glitch {
          0% {
            text-shadow: 2px 0 red, -2px 0 cyan;
          }
          20% {
            text-shadow: -2px 0 red, 2px 0 cyan;
          }
          40% {
            text-shadow: 2px 0 red, -2px 0 cyan;
          }
          60% {
            text-shadow: -2px 0 red, 2px 0 cyan;
          }
          80% {
            text-shadow: 2px 0 red, -2px 0 cyan;
          }
          100% {
            text-shadow: none;
          }
        }
        .animate-glitch {
          animation: glitch 1s infinite;
        }
        @keyframes scroll {
          0% {
            transform: translateY(0);
          }
          100% {
            transform: translateY(-100%);
          }
        }
        .animate-scroll {
          animation: scroll 20s linear infinite;
        }
      `}</style>
    </div>
  );
};

export default UnauthorizedPage;
