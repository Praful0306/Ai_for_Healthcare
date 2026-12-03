import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { AuthResponse, Lang } from "@contracts";
import { useAuth } from "@/lib/auth";
import { apiFetch, ApiClientError } from "@/lib/http";
import { setAppLanguage, useT } from "@/lib/i18n";
import { LanguageSwitcher, ShaderBackground, ThemeToggle } from "@/components/common";
import { useTheme } from "@/app/theme";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const signupSchema = z.object({
  intent: z.enum(["citizen", "doctor"]),
  full_name: z.string().trim().min(2),
  email: z.string().trim().email(),
  phone: z.string().trim().optional(),
  password: z.string().min(8),
  preferred_language: z.enum(["kn", "hi", "en"]),
});

type SignupValues = z.infer<typeof signupSchema>;

export function SignupPage() {
  const { setSession } = useAuth();
  const { theme } = useTheme();
  const t = useT("auth");
  const tc = useT("common");
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      intent: "citizen",
      full_name: "",
      email: "",
      phone: "",
      password: "",
      preferred_language: "en",
    },
  });

  const intent = form.watch("intent");

  const onSubmit = async (values: SignupValues) => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<AuthResponse>("POST", "/auth/register", {
        intent: values.intent,
        full_name: values.full_name,
        email: values.email,
        phone: values.phone?.trim() ? values.phone.trim() : null,
        password: values.password,
        preferred_language: values.preferred_language,
      });
      setSession(res);
      await setAppLanguage(values.preferred_language);
      navigate(values.intent === "doctor" ? "/doctor/apply" : "/onboarding", { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        const key = `signup.errors.${err.code}`;
        const msg = t(key);
        setErrorMsg(msg !== key ? msg : err.message);
      } else {
        setErrorMsg(tc("errorGeneric"));
      }
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
      </div>

      <div className="mb-5 flex w-full max-w-md items-center justify-between gap-2">
        <Link
          to="/"
          className="morphism-clay inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-xs font-bold tracking-wider uppercase text-[var(--fg)] hover:border-[var(--primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>{tc("backToHome")}</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          <ThemeToggle />
        </div>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="font-display text-2xl uppercase">{t("signup.title")}</CardTitle>
          <CardDescription>{t("signup.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs
            value={intent}
            onValueChange={(v) => form.setValue("intent", v as "citizen" | "doctor")}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="citizen">{t("signup.citizen")}</TabsTrigger>
              <TabsTrigger value="doctor">{t("signup.doctor")}</TabsTrigger>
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
                name="preferred_language"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("signup.language")}</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(val) => {
                        field.onChange(val);
                        void setAppLanguage(val as Lang);
                      }}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="kn">{"ಕನ್ನಡ"}</SelectItem>
                        <SelectItem value="hi">{"हिन्दी"}</SelectItem>
                        <SelectItem value="en">{"English"}</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="full_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("signup.fullName")}</FormLabel>
                    <FormControl>
                      <Input {...field} autoComplete="name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("signup.email")}</FormLabel>
                    <FormControl>
                      <Input {...field} type="email" autoComplete="email" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("signup.phone")}</FormLabel>
                    <FormControl>
                      <Input {...field} type="tel" placeholder="+919876543210" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("signup.password")}</FormLabel>
                    <FormControl>
                      <Input {...field} type="password" autoComplete="new-password" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? t("signup.creating") : t("signup.submit")}
              </Button>
            </form>
          </Form>

          <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-sm">
            <span className="text-[var(--muted)]">{t("signup.haveAccount")}</span>
            <Link to="/login" className="font-semibold text-[var(--primary)] hover:underline">
              {t("hero.signIn")}
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
