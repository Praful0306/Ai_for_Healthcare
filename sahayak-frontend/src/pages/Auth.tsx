import { useEffect, useState } from "react"
import { useNavigate, useSearchParams } from "react-router-dom"
import { motion, AnimatePresence } from "framer-motion"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"
import {
  Stethoscope, HeartHandshake, UserRound, ArrowLeft, ArrowRight, Loader2, Eye, EyeOff, Zap, Mail, Check, ShieldCheck, WifiOff, Languages,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { storeSession } from "@/lib/auth"
import { emailLogin, registerUser } from "@/lib/api"
import { useStore } from "@/store/useStore"
import { applyRole } from "@/lib/theme"
import { Logo } from "@/components/brand/Logo"

// ── Types ─────────────────────────────────────────────────────────────────────
type Role = "patient" | "doctor" | "asha"
type AuthMode = "select-role" | "login" | "register"

const ROLES = [
  { id: "asha" as Role, label: "ASHA worker", hindi: "आशा कार्यकर्ता", sub: "Visits, mothers, children and village reports", icon: HeartHandshake, featured: true },
  { id: "patient" as Role, label: "Patient", hindi: "मरीज़", sub: "Check symptoms, keep your reports", icon: UserRound, featured: false },
  { id: "doctor" as Role, label: "Doctor", hindi: "डॉक्टर", sub: "Triaged cases and full histories", icon: Stethoscope, featured: false },
]

const loginSchema = z.object({
  email:    z.string().email("Invalid email").refine(
    (e) => e.trim().toLowerCase().endsWith("@gmail.com"),
    "Only @gmail.com emails are allowed"
  ),
  password: z.string().min(6, "Min 6 characters"),
  phone:    z.string().optional(),
})

const registerSchema = z.object({
  email:    z.string().email("Invalid email").refine(
    (e) => e.trim().toLowerCase().endsWith("@gmail.com"),
    "Only @gmail.com emails are allowed"
  ),
  password: z.string().min(6, "Min 6 characters"),
  name:         z.string().min(2, "Min 2 characters"),
  phone:        z.string().optional(),
  district:     z.string().optional(),
  specialization: z.string().optional(),
})

type LoginForm    = z.infer<typeof loginSchema>
type RegisterForm = z.infer<typeof registerSchema>

export default function Auth() {
  const navigate      = useNavigate()
  const [params]      = useSearchParams()
  const { setAuth }   = useStore()

  const qRole = params.get("role")
  const initialRole: Role | null = qRole === "patient" || qRole === "doctor" || qRole === "asha" ? qRole : null
  const [role,     setRole]   = useState<Role | null>(initialRole)
  const [mode,     setMode]   = useState<AuthMode>(initialRole ? "login" : "select-role")
  const [loading,  setLoading]= useState(false)
  const [showPwd,  setShowPwd]= useState(false)

  const loginForm = useForm<LoginForm>({ resolver: zodResolver(loginSchema) })
  const regForm   = useForm<RegisterForm>({ resolver: zodResolver(registerSchema) })

  const ROLE_ROUTES: Record<Role, string> = {
    patient: "/patient",
    doctor:  "/doctor",
    asha:    "/asha",
  }

  function handleRoleSelect(r: Role) {
    setRole(r)
    setMode("login")
  }

  // ── Email login (simple — any @gmail.com works) ─────────────────────────
  async function handleLogin(data: LoginForm) {
    if (!role) return
    setLoading(true)
    try {
      // Try login first
      if (role === "asha" && (data.phone ?? "").replace(/\D/g, "").length < 10) {
        toast.error("Enter the ASHA worker's 10-digit mobile number so patients can be connected.")
        setLoading(false)
        return
      }
      const res = await emailLogin(data.email, data.password, data.phone)
      const displayName = res.full_name ?? res.name ?? data.email.split("@")[0]
      storeSession(res.access_token, res.role, { name: displayName, id: res.user_id })
      setAuth(
        { id: res.user_id, name: displayName, email: data.email, role: res.role as Role, patient_id: res.patient_id ?? null, phone: res.phone ?? data.phone },
        res.access_token
      )
      toast.success(`Welcome, ${displayName}!`)
      navigate(ROLE_ROUTES[res.role as Role], { replace: true })
    } catch (err) {
      // Auto-register if login fails due to invalid credentials
      if (err instanceof Error && (err.message.includes("Invalid email or password") || err.message.includes("401"))) {
        try {
          const res = await registerUser({
            name: data.email.split("@")[0],
            email: data.email,
            password: data.password,
            role: role,
            specialization: "",
            district: "Unknown",
            phone: data.phone ?? "",
          })
          const displayName = res.full_name ?? res.name ?? data.email.split("@")[0]
          storeSession(res.access_token, res.role, { name: displayName, id: res.user_id })
          setAuth(
            { id: res.user_id, name: displayName, email: data.email, role: res.role as Role, patient_id: res.patient_id ?? null },
            res.access_token
          )
          toast.success(`Account created automatically! Welcome, ${displayName}!`)
          navigate(ROLE_ROUTES[res.role as Role], { replace: true })
        } catch (regErr) {
          toast.error(regErr instanceof Error ? regErr.message : "Auto-registration failed")
        }
      } else {
        toast.error(err instanceof Error ? err.message : "Login failed")
      }
    } finally {
      setLoading(false)
    }
  }

  // ── Email register (simple — any @gmail.com works) ──────────────────────
  async function handleRegister(data: RegisterForm) {
    if (!role) return
    if (role === "asha" && (data.phone ?? "").replace(/\D/g, "").length < 10) {
      toast.error("Enter your 10-digit mobile. Patients who ask for you are transferred to it.")
      return
    }
    setLoading(true)
    try {
      // Call backend register
      const res = await registerUser({
        name: data.name,
        email: data.email,
        password: data.password,
        role: role,
        specialization: data.specialization,
        district: data.district,
        phone: data.phone,
      })
      const displayName = res.full_name ?? res.name ?? data.name
      storeSession(res.access_token, res.role, { name: displayName, id: res.user_id })
      setAuth(
        { id: res.user_id, name: displayName, email: data.email, role: res.role as Role, patient_id: res.patient_id ?? null, phone: res.phone ?? (data.phone || null) },
        res.access_token
      )
      toast.success(`Account created! Welcome, ${displayName}!`)
      navigate(ROLE_ROUTES[res.role as Role], { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed")
    } finally {
      setLoading(false)
    }
  }


  useEffect(() => {
    applyRole(role ?? "patient")
  }, [role])

  function startDemo() {
    if (!role) return
    const demoNames = { patient: "Priya Devi", doctor: "Dr. Arjun Sharma", asha: "Sunita ASHA Worker" }
    // clear any real-user token so the demo never sends a stale JWT
    localStorage.removeItem("sahayak_token")
    localStorage.removeItem("sahayak_role")
    localStorage.removeItem("sahayak_user")
    sessionStorage.removeItem("sahayak_patient_id")
    const typed = (loginForm.getValues("phone") || regForm.getValues("phone") || "").replace(/\D/g, "")
    const phone = role === "asha" && typed.length >= 10 ? `+91${typed.slice(-10)}` : null
    setAuth({ id: 999, name: demoNames[role] ?? "Demo User", role, isDemo: true, phone }, "demo_token")
    navigate("/" + role)
  }

  const selectedRole = ROLES.find((r) => r.id === role)
  const emailError = mode === "login" ? loginForm.formState.errors.email : regForm.formState.errors.email
  const pwdError = mode === "login" ? loginForm.formState.errors.password : regForm.formState.errors.password
  const field =
    "h-12 w-full rounded-xl border border-line-strong bg-white px-4 text-[15px] text-ink shadow-[inset_0_1px_2px_rgb(11_31_36/0.04)] outline-none transition-[border-color,box-shadow] placeholder:text-ink-4 focus:border-role-500 focus:shadow-ring"
  const label = "mb-1.5 block text-[13px] font-semibold text-ink-2"

  return (
    <div className="flex min-h-[100dvh] bg-canvas">
      {/* ── Story panel ─────────────────────────────────────────────────── */}
      <aside className="relative hidden w-[44%] max-w-[640px] overflow-hidden bg-role-800 p-12 text-white transition-colors duration-700 lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div className="absolute -left-40 -top-40 h-[560px] w-[560px] rounded-full bg-role-500/50 blur-[120px] transition-colors duration-700" />
          <div className="absolute -bottom-48 -right-24 h-[460px] w-[460px] rounded-full bg-saffron-500/30 blur-[120px]" />
          <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(white_1px,transparent_1px)] [background-size:22px_22px]" />
          <svg viewBox="0 0 600 120" className="absolute top-[24%] left-0 h-24 w-full text-white/25" preserveAspectRatio="none">
            <path d="M0 60 H220 l12 -14 l10 14 h18 l10 -40 l14 80 l12 -60 l10 20 h30 l10 -10 l10 10 H600" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </div>

        <button onClick={() => navigate("/")} className="relative flex w-fit items-center gap-2.5" aria-label="Back to home">
          <span className="flex h-9 w-9 items-center justify-center rounded-[30%] bg-white text-role-700">
            <svg viewBox="0 0 64 64" className="h-[70%] w-[70%]" fill="none"><path d="M6 34h12l5-10 8 21 7-28 5 17h15" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><circle cx="49" cy="34" r="4" fill="#FF9F72" /></svg>
          </span>
          <span className="font-display text-[19px] font-semibold tracking-[-0.02em]">Sahayak.</span>
        </button>

        <div className="relative mt-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={role ?? "none"}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            >
              <p lang="hi" className="font-devanagari text-[15px] text-white/70">{selectedRole?.hindi ?? "सहायक"}</p>
              <h2 className="mt-3 max-w-md font-display text-[44px] font-semibold leading-[1.02] tracking-[-0.03em]">
                {role === "asha" ? "The first responder for her whole village." : role === "doctor" ? "Every case arrives with its full story." : role === "patient" ? "Your health record, in your language." : "Care that keeps working when the signal doesn't."}
              </h2>
            </motion.div>
          </AnimatePresence>
          <ul className="mt-10 space-y-3.5 text-[15px] text-white/85">
            <li className="flex items-center gap-3"><ShieldCheck className="h-4 w-4 text-saffron-300" />Checked against 12 ICMR and WHO protocols</li>
            <li className="flex items-center gap-3"><Languages className="h-4 w-4 text-saffron-300" />Speak in Hindi, English or both</li>
            <li className="flex items-center gap-3"><WifiOff className="h-4 w-4 text-saffron-300" />Saves on the device when offline</li>
          </ul>
        </div>
        <p className="relative mt-14 text-[12px] text-white/50">Sahayak supports health workers. It does not replace a doctor&rsquo;s diagnosis.</p>
      </aside>

      {/* ── Form side ───────────────────────────────────────────────────── */}
      <main className="relative flex flex-1 items-center justify-center overflow-y-auto px-5 py-12 sm:px-10">
        <div className="pointer-events-none absolute inset-0 bg-grid opacity-60 [mask-image:radial-gradient(ellipse_60%_50%_at_50%_30%,black,transparent)]" aria-hidden="true" />
        <div className="relative w-full max-w-[440px]">
          <button onClick={() => navigate("/")} className="mb-10 lg:hidden" aria-label="Back to home">
            <Logo />
          </button>

          <AnimatePresence mode="wait">
            {mode === "select-role" ? (
              <motion.div key="roles" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
                <h1 className="font-display text-[34px] font-semibold leading-tight tracking-[-0.03em] text-ink">Who&rsquo;s signing in?</h1>
                <p className="mt-2 text-[15px] text-ink-3">Pick your role. You can switch later.</p>
                <div className="mt-8 space-y-3">
                  {ROLES.map((r, i) => {
                    const Icon = r.icon
                    const tone = r.id === "asha" ? "bg-saffron-500" : r.id === "doctor" ? "bg-cobalt-600" : "bg-care-600"
                    return (
                      <motion.button
                        key={r.id}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.06 + i * 0.07, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                        onClick={() => handleRoleSelect(r.id)}
                        className="group flex w-full items-center gap-4 rounded-2xl border border-line bg-white p-4 text-left shadow-soft transition-[transform,box-shadow,border-color] duration-300 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
                      >
                        <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white", tone)}>
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="text-[16px] font-semibold text-ink">{r.label}</span>
                            {r.featured && <span className="rounded-full bg-saffron-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-saffron-700">Most used</span>}
                          </span>
                          <span className="mt-0.5 block truncate text-[13px] text-ink-3">{r.sub}</span>
                        </span>
                        <ArrowRight className="h-4 w-4 text-ink-4 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-ink" />
                      </motion.button>
                    )
                  })}
                </div>
              </motion.div>
            ) : (
              <motion.form
                key={mode}
                onSubmit={mode === "login" ? loginForm.handleSubmit(handleLogin) : regForm.handleSubmit(handleRegister)}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                noValidate
              >
                <button
                  type="button"
                  onClick={() => { setMode("select-role"); setRole(null) }}
                  className="mb-6 flex w-fit items-center gap-1.5 text-[13px] font-semibold text-ink-3 transition-colors hover:text-ink"
                >
                  <ArrowLeft className="h-4 w-4" /> Change role
                </button>

                {selectedRole && (
                  <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-role-50 px-3 py-1.5 text-[12.5px] font-semibold text-role-700 ring-1 ring-inset ring-role-200">
                    <selectedRole.icon className="h-3.5 w-3.5" /> {selectedRole.label}
                  </span>
                )}
                <h1 className="font-display text-[34px] font-semibold leading-tight tracking-[-0.03em] text-ink">
                  {mode === "login" ? "Welcome back" : "Create your account"}
                </h1>
                <p className="mt-2 text-[15px] text-ink-3">{mode === "login" ? "Sign in to continue." : "It takes under a minute."}</p>

                <div className="mt-6 flex items-center gap-2.5 rounded-xl bg-cobalt-50 px-3.5 py-2.5 text-[13px] text-cobalt-800">
                  <Mail className="h-4 w-4 shrink-0" />
                  Use a <span className="font-semibold">@gmail.com</span> address.
                </div>

                <div className="mt-6 space-y-4">
                  {mode === "register" && (
                    <>
                      <div>
                        <label htmlFor="name" className={label}>Full name</label>
                        <input id="name" autoComplete="name" placeholder={role === "doctor" ? "Dr. Arjun Sharma" : role === "asha" ? "Sunita Devi" : "Priya Sharma"} className={field} {...regForm.register("name")} />
                        {regForm.formState.errors.name && <p className="mt-1.5 text-[12.5px] font-medium text-red-600">{regForm.formState.errors.name.message}</p>}
                      </div>
                      <div>
                        <label htmlFor="phone" className={label}>Mobile number {role === "asha" ? <span className="font-normal text-ink-4">(patients are transferred here)</span> : <span className="font-normal text-ink-4">(optional)</span>}</label>
                        <div className="flex gap-2">
                          <span className="flex h-12 items-center rounded-xl border border-line-strong bg-surface-2 px-3 text-[14px] font-medium text-ink-2">+91</span>
                          <input id="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="9876543210" maxLength={10} className={field} {...regForm.register("phone")} />
                        </div>
                      </div>
                      {role === "doctor" && (
                        <div>
                          <label htmlFor="specialization" className={label}>Specialisation</label>
                          <input id="specialization" placeholder="General medicine, paediatrics…" className={field} {...regForm.register("specialization")} />
                        </div>
                      )}
                      {role === "asha" && (
                        <div>
                          <label htmlFor="district" className={label}>District / block</label>
                          <input id="district" placeholder="Sitapur, Uttar Pradesh" className={field} {...regForm.register("district")} />
                        </div>
                      )}
                    </>
                  )}

                  {mode === "login" && role === "asha" && (
                    <div>
                      <label htmlFor="asha-phone" className={label}>ASHA mobile number</label>
                      <div className="flex gap-2">
                        <span className="flex h-12 items-center rounded-xl border border-line-strong bg-surface-2 px-3 text-[14px] font-medium text-ink-2">+91</span>
                        <input id="asha-phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="9876543210" maxLength={10} className={field} {...loginForm.register("phone")} />
                      </div>
                      <p className="mt-1.5 text-[12.5px] text-ink-3">Patients who ask for you are connected to this number.</p>
                    </div>
                  )}

                  <div>
                    <label htmlFor="email" className={label}>Email</label>
                    <input id="email" type="email" autoComplete="email" placeholder="you@gmail.com" className={field} {...(mode === "login" ? loginForm.register("email") : regForm.register("email"))} />
                    {emailError && <p className="mt-1.5 text-[12.5px] font-medium text-red-600">{emailError.message}</p>}
                  </div>

                  <div>
                    <label htmlFor="password" className={label}>Password</label>
                    <div className="relative">
                      <input
                        id="password"
                        type={showPwd ? "text" : "password"}
                        autoComplete={mode === "login" ? "current-password" : "new-password"}
                        placeholder="At least 6 characters"
                        className={cn(field, "pr-12")}
                        {...(mode === "login" ? loginForm.register("password") : regForm.register("password"))}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPwd((v) => !v)}
                        className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink"
                        aria-label={showPwd ? "Hide password" : "Show password"}
                      >
                        {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {pwdError && <p className="mt-1.5 text-[12.5px] font-medium text-red-600">{pwdError.message}</p>}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-7 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-role-600 text-[15px] font-semibold text-white shadow-[0_12px_24px_-12px_rgb(var(--role-600)/0.8)] transition-[transform,background-color] duration-200 hover:-translate-y-px hover:bg-role-700 disabled:translate-y-0 disabled:opacity-60"
                >
                  {loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Please wait…</> : mode === "login" ? "Sign in" : "Create account"}
                </button>

                {mode === "login" && role && (
                  <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-dashed border-line-strong bg-white/70 px-4 py-3">
                    <div className="text-[12.5px] leading-relaxed text-ink-3">
                      Test account
                      <br />
                      <span className="num text-ink">{role}@gmail.com</span> · <span className="num text-ink">123456</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { loginForm.setValue("email", `${role}@gmail.com`); loginForm.setValue("password", "123456") }}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-[12.5px] font-semibold text-ink-2 hover:text-ink"
                    >
                      <Check className="h-3.5 w-3.5" /> Fill in
                    </button>
                  </div>
                )}

                <div className="my-6 flex items-center gap-3">
                  <span className="h-px flex-1 bg-line" />
                  <span className="text-[12px] font-medium text-ink-4">or</span>
                  <span className="h-px flex-1 bg-line" />
                </div>

                <button
                  type="button"
                  onClick={startDemo}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-line-strong bg-white text-[14.5px] font-semibold text-ink transition-colors hover:bg-surface-2"
                >
                  <Zap className="h-4 w-4 text-saffron-500" />
                  Explore the demo (no backend needed)
                </button>

                <p className="mt-6 text-center text-[14px] text-ink-3">
                  {mode === "login" ? "New here? " : "Already have an account? "}
                  <button type="button" className="font-semibold text-role-700 hover:underline" onClick={() => setMode(mode === "login" ? "register" : "login")}>
                    {mode === "login" ? "Create an account" : "Sign in"}
                  </button>
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  )
}
