import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import type { AuthResponse } from "@contracts";
import { useAuth } from "@/lib/auth";
import { apiFetch, ApiClientError } from "@/lib/http";
import { useT } from "@/lib/i18n";
import { ShaderBackground } from "@/components/common";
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
import { resolvePostLoginPath } from "@/features/auth/LoginForm";

const schema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(8),
  confirm_password: z.string().min(8),
});

type Values = z.infer<typeof schema>;

export function ChangePasswordPage() {
  const { setSession } = useAuth();
  const { theme } = useTheme();
  const t = useT("auth");
  const tc = useT("common");
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { current_password: "", new_password: "", confirm_password: "" },
  });

  const onSubmit = async (values: Values) => {
    setErrorMsg(null);
    if (values.new_password !== values.confirm_password) {
      setErrorMsg(t("changePassword.mismatch"));
      return;
    }
    try {
      const res = await apiFetch<AuthResponse>("POST", "/auth/change-password", {
        current_password: values.current_password,
        new_password: values.new_password,
      });
      setSession(res);
      toast.success(t("changePassword.success"));
      navigate(resolvePostLoginPath(res.me), { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : tc("errorGeneric"));
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="fixed inset-0 -z-10">
        <ShaderBackground tone={theme} />
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="font-display text-2xl uppercase">
            {t("changePassword.title")}
          </CardTitle>
          <CardDescription>{t("changePassword.subtitle")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-[10px] border border-[#DC2626]/40 bg-[#DC2626]/10 px-3.5 py-2.5 text-sm font-semibold text-[#B91C1C]"
            >
              {errorMsg}
            </div>
          )}

          <Form {...form}>
            <form onSubmit={(e) => void form.handleSubmit(onSubmit)(e)} className="space-y-4">
              <FormField
                control={form.control}
                name="current_password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("changePassword.currentPassword")}</FormLabel>
                    <FormControl>
                      <Input {...field} type="password" autoComplete="current-password" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="new_password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("changePassword.newPassword")}</FormLabel>
                    <FormControl>
                      <Input {...field} type="password" autoComplete="new-password" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="confirm_password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("changePassword.confirmPassword")}</FormLabel>
                    <FormControl>
                      <Input {...field} type="password" autoComplete="new-password" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                {t("changePassword.submit")}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
