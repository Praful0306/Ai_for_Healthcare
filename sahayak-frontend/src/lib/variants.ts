import type { Variants } from "framer-motion"

/** Shared entrance motion for dashboard blocks: expo-out rise, staggered children. */
export const rise: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] as const } },
}
export const riseGroup: Variants = { hidden: {}, visible: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } } }
