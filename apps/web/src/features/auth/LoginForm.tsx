import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { Me } from "@contracts";
import { roleHome, useAuth } from "@/lib/auth";
import { ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type LoginTab = "citizen_doctor" | "asha" | "admin";

const loginSchema = z.object({
  identifier: z.string().trim().min(2),
  password: z.string().min(4),
});

type LoginValues = z.infer<typeof loginSchema>;

export function resolvePostLoginPath(me: Me): string {
  if (me.must_change_password) return "/change-password";
  if (me.role === "citizen" && !me.onboarding_complete) return "/onboarding";
  if (me.role === "doctor" && me.doctor_verification_status !== "APPROVED") {
    return me.doctor_verification_status ? "/doctor/status" : "/doctor/apply";
  }
  return roleHome(me.role);
}

export interface LoginFormProps {
  initialTab?: LoginTab;
  onSuccess?: () => void;
}

export function LoginForm({ initialTab = "citizen_doctor", onSuccess }: LoginFormProps) {
  const { login } = useAuth();
  const t = useT("auth");
  const tc = useT("common");
  const navigate = useNavigate();

  const [tab, setTab] = useState<LoginTab>(initialTab);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showDemo, setShowDemo] = useState(false);

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
  });

  const handleTabChange = (val: string) => {
    setTab(val as LoginTab);
    setErrorMsg(null);
    form.reset({ identifier: "", password: "" });
  };

  const fillDemo = (nextTab: LoginTab, id: string, pw: string) => {
    setTab(nextTab);
    setErrorMsg(null);
    form.setValue("identifier", id, { shouldValidate: true });
    form.setValue("password", pw, { shouldValidate: true });
  };

  const onSubmit = async (values: LoginValues) => {
    setErrorMsg(null);
    try {
      const me = await login({
        identifier: values.identifier.trim(),
        password: values.password,
      });
      onSuccess?.();
      navigate(resolvePostLoginPath(me), { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        const knownKey = `login.errors.${err.code}`;
        const translated = t(knownKey);
        setErrorMsg(translated !== knownKey ? translated : err.message);
      } else {
        setErrorMsg(tc("errorGeneric"));
      }
    }
  };

  const idLabel =
    tab === "asha"
      ? t("login.ashaId")
      : tab === "admin"
        ? t("login.adminIdentifier")
        : t("login.identifier");

  const idPlaceholder =
    tab === "asha"
      ? t("login.ashaPlaceholder")
      : tab === "admin"
        ? "admin"
        : t("login.identifierPlaceholder");

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={handleTabChange}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="citizen_doctor">{t("login.tabCitizenDoctor")}</TabsTrigger>
          <TabsTrigger value="asha">{t("login.tabAsha")}</TabsTrigger>
          <TabsTrigger value="admin">{t("login.tabAdmin")}</TabsTrigger>
        </TabsList>
      </Tabs>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-[10px] border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]"
        >
          {errorMsg}
        </div>
      )}

      <Form {...form}>
        <form onSubmit={(e) => void form.handleSubmit(onSubmit)(e)} className="space-y-4">
          <FormField
            control={form.control}
            name="identifier"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{idLabel}</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    autoComplete="username"
                    inputMode={tab === "asha" ? "text" : "email"}
                    placeholder={idPlaceholder}
                  />
                </FormControl>
                {tab === "asha" && <FormDescription>{t("login.ashaHint")}</FormDescription>}
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="password"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t("login.password")}</FormLabel>
                <FormControl>
                  <Input {...field} type="password" autoComplete="current-password" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <Button
            type="submit"
            className="w-full"
            disabled={form.formState.isSubmitting}
          >
            {form.formState.isSubmitting ? t("login.signingIn") : t("login.submit")}
          </Button>
        </form>
      </Form>

      <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-sm">
        <span className="text-[var(--muted)]">{t("login.noAccount")}</span>
        <Link to="/signup" className="font-semibold text-[var(--primary)] hover:underline">
          {t("login.createAccount")}
        </Link>
      </div>

      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowDemo((v) => !v)}
          className="text-xs font-medium text-[var(--muted)] hover:text-[var(--fg)] underline cursor-pointer"
        >
          {t("login.demoHelper")}
        </button>
        {showDemo && (
          <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--rail)] p-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="glass-interactive justify-start border-[var(--border)]"
              onClick={() => fillDemo("citizen_doctor", "lakshmi@demo.sahayak", "Citizen@12345")}
            >
              {t("login.demoCitizen")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="glass-interactive justify-start border-[var(--border)]"
              onClick={() => fillDemo("asha", "sunita.asha", "Asha@12345")}
            >
              {t("login.demoAsha")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="glass-interactive justify-start border-[var(--border)]"
              onClick={() => fillDemo("citizen_doctor", "dr.patil@demo.sahayak", "Doctor@12345")}
            >
              {t("login.demoDoctor")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="glass-interactive justify-start border-[var(--border)]"
              onClick={() => fillDemo("admin", "admin", "Admin@12345")}
            >
              {t("login.demoAdmin")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
