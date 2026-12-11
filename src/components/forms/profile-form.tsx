"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateProfile } from "@/lib/auth/actions";
import { profileSchema, type ProfileInput } from "@/lib/validation/auth";
import { describedBy, FormField } from "./form-field";

export function ProfileForm({ initialFullName }: { initialFullName: string }) {
  const [status, setStatus] = useState<{ tone: "error" | "success"; message: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: initialFullName },
  });

  const onSubmit = handleSubmit(async (values) => {
    setStatus(null);
    const result = await updateProfile(values);
    if (result.ok) {
      reset(values);
      setStatus({ tone: "success", message: "Name saved." });
    } else {
      setStatus({ tone: "error", message: result.error });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-md space-y-4">
      {status && <Alert tone={status.tone === "success" ? "success" : "error"}>{status.message}</Alert>}
      <FormField id="fullName" label="Full name" error={errors.fullName?.message}>
        <Input
          id="fullName"
          autoComplete="name"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.fullName)}
          aria-describedby={describedBy("fullName", Boolean(errors.fullName))}
          {...register("fullName")}
        />
      </FormField>
      <Button type="submit" disabled={isSubmitting || !isDirty}>
        {isSubmitting ? "Saving..." : "Save name"}
      </Button>
    </form>
  );
}
