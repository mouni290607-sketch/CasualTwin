import { motion } from 'motion/react';
import { useEffect } from 'react';

interface IntroSplashProps {
  onComplete: () => void;
}

const NETWORK_NODES = [
  { id: 'n1', cx: 180, cy: 140, r: 5 },
  { id: 'n2', cx: 340, cy: 90, r: 4 },
  { id: 'n3', cx: 520, cy: 160, r: 6 },
  { id: 'n4', cx: 690, cy: 110, r: 4 },
  { id: 'n5', cx: 240, cy: 330, r: 5 },
  { id: 'n6', cx: 430, cy: 290, r: 6 },
  { id: 'n7', cx: 630, cy: 340, r: 5 },
  { id: 'n8', cx: 810, cy: 240, r: 4 },
];

const NETWORK_LINKS = [
  ['n1', 'n2'],
  ['n2', 'n3'],
  ['n3', 'n4'],
  ['n1', 'n5'],
  ['n5', 'n6'],
  ['n2', 'n6'],
  ['n3', 'n6'],
  ['n6', 'n7'],
  ['n3', 'n8'],
  ['n7', 'n8'],
];

export function IntroSplash({ onComplete }: IntroSplashProps) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onComplete();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  const nodeById = Object.fromEntries(NETWORK_NODES.map((n) => [n.id, n]));

  return (
    <motion.div
      role="status"
      aria-label="Loading CausalTwin"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#050914] px-6 text-center overflow-hidden"
    >
      {/* Animated Causal Network Backdrop */}
      <svg
        viewBox="0 0 960 460"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="splashGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#050914" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="960" height="460" fill="url(#splashGlow)" />

        {NETWORK_LINKS.map(([fromId, toId], idx) => {
          const from = nodeById[fromId];
          const to = nodeById[toId];
          return (
            <motion.line
              key={`${fromId}-${toId}`}
              x1={from.cx}
              y1={from.cy}
              x2={to.cx}
              y2={to.cy}
              stroke="#22D3EE"
              strokeWidth="1.2"
              strokeDasharray="6 6"
              initial={{ strokeOpacity: 0.15, strokeDashoffset: 0 }}
              animate={{ strokeOpacity: [0.15, 0.55, 0.15], strokeDashoffset: -36 }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                ease: 'linear',
                delay: idx * 0.08,
              }}
            />
          );
        })}

        {NETWORK_NODES.map((node, idx) => (
          <motion.g
            key={node.id}
            initial={{ opacity: 0.35 }}
            animate={{ opacity: [0.35, 1, 0.35], scale: [1, 1.25, 1] }}
            transition={{
              duration: 1.8,
              repeat: Infinity,
              delay: idx * 0.15,
              ease: 'easeInOut',
            }}
          >
            <circle cx={node.cx} cy={node.cy} r={node.r * 2.2} fill="#06B6D4" fillOpacity="0.16" />
            <circle cx={node.cx} cy={node.cy} r={node.r} fill="#22D3EE" />
          </motion.g>
        ))}
      </svg>

      {/* Center Content */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative flex flex-col items-center max-w-2xl"
      >
        <div className="mb-6 flex items-center justify-center w-20 h-20 rounded-2xl bg-[#0B162C]/90 border border-cyan-400/50 shadow-[0_0_55px_rgba(6,182,212,0.38)]">
          <svg
            width="44"
            height="44"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <circle cx="10.5" cy="11" r="2.7" fill="#22D3EE" />
            <circle cx="21.5" cy="11" r="2.7" stroke="#22D3EE" strokeWidth="1.75" />
            <circle cx="16" cy="21.5" r="3" fill="#06B6D4" />
            <path
              d="M12.5 12.6L14.8 19.2M19.5 12.6L17.2 19.2M13 11H19"
              stroke="#38BDF8"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-white">
          Causal<span className="text-cyan-400">Twin</span>
        </h1>

        <p className="mt-4 text-base sm:text-xl font-medium text-cyan-200 text-balance">
          Discover the Cause. Predict the Impact. Prevent the Failure.
        </p>

        <p className="mt-2 text-xs sm:text-sm text-slate-400 tracking-wide">
          Causal Intelligence for Industrial Systems.
        </p>

        <div className="mt-8 w-60 h-1 rounded-full bg-slate-800/90 overflow-hidden">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 1.9, ease: 'linear' }}
            style={{ transformOrigin: 'left' }}
            className="h-full w-full bg-gradient-to-r from-cyan-500 via-sky-400 to-teal-300"
          />
        </div>
      </motion.div>
    </motion.div>
  );
}
