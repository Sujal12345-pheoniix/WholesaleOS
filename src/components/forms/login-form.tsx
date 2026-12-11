"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn } from "@/lib/auth/actions";
import { loginSchema, type LoginInput } from "@/lib/validation/auth";
import { describedBy, FormField } from "./form-field";

type LoginFormProps = {
  next: string;
  /** Message from the URL, e.g. when a session expired. */
  notice?: string;
  configured: boolean;
};

export function LoginForm({ next, notice, configured }: LoginFormProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const result = await signIn(values, next);
    // On success the action redirects, so this only runs for failures.
    if (result && !result.ok) setServerError(result.error);
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {notice && <Alert tone="warning">{notice}</Alert>}
      {!configured && (
        <Alert tone="warning">
          The app is not connected to Supabase yet. Add the two NEXT_PUBLIC_SUPABASE values to .env.local,
          then restart the dev server.
        </Alert>
      )}
      {serverError && <Alert>{serverError}</Alert>}

      <FormField id="email" label="Email" error={errors.email?.message}>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          disabled={!configured || isSubmitting}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={describedBy("email", Boolean(errors.email))}
          {...register("email")}
        />
      </FormField>

      <FormField id="password" label="Password" error={errors.password?.message}>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          disabled={!configured || isSubmitting}
          aria-invalid={Boolean(errors.password)}
          aria-describedby={describedBy("password", Boolean(errors.password))}
          {...register("password")}
        />
      </FormField>

      <Button type="submit" className="w-full" disabled={!configured || isSubmitting}>
        {isSubmitting ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
