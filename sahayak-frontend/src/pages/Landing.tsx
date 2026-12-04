import { useEffect, useLayoutEffect, useRef } from "react"
import { useNavigate } from "react-router-dom"
import { useStore } from "@/store/useStore"
import { initLanding, landingMarkup } from "@/landing/landingScene"

/**
 * Public landing page (`/`): the HEALTHCARE design landing (loader + liquid-glass logo,
 * WebGL particle scene, ScrollSmoother, marquees, burger menu, liquid-glass role tabs),
 * ported from the static design in src/landing/. Role tabs go to /auth?role=<role> and
 * the design's dashboard links go to /auth.
 *
 * The markup is plain HTML owned by initLanding(); React only provides the root element.
 * initLanding() returns a full cleanup (styles, canvas, listeners, GSAP, WebGL), so leaving
 * `/` leaves nothing behind, and StrictMode's double mount re-initialises cleanly.
 */
export default function Landing() {
  const navigate = useNavigate()
  const { isAuthenticated, user } = useStore()
  const rootRef = useRef<HTMLDivElement>(null)
  const navigateRef = useRef(navigate)
  const redirecting = Boolean(isAuthenticated && user?.role)

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated && user?.role) {
      navigate("/" + user.role)
    }
  }, [isAuthenticated, user, navigate])

  // Keep the latest navigate for the landing runtime without re-initialising it.
  useLayoutEffect(() => {
    navigateRef.current = navigate
  }, [navigate])

  // Layout effect: the landing CSS must be in before the first paint (no unstyled flash).
  useLayoutEffect(() => {
    const root = rootRef.current
    if (redirecting || !root) return
    return initLanding(root, { navigate: (to) => navigateRef.current(to) })
  }, [redirecting])

  if (redirecting) return null

  return (
    <div
      ref={rootRef}
      className="sh-landing"
      dangerouslySetInnerHTML={{ __html: landingMarkup }}
    />
  )
}
