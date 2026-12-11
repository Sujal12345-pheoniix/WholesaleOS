"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { describedBy, FormField } from "@/components/forms/form-field";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { addContact, deleteContact } from "@/lib/suppliers/actions";
import { contactSchema, type ContactInput } from "@/lib/validation/catalog";

export type ContactRow = {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  is_primary: boolean;
};

const EMPTY: ContactInput = { name: "", role: "", phone: "", email: "", isPrimary: false, notes: "" };

/** Contacts for one supplier. A phone number or an email is required, matching the database rule. */
export function ContactManager({ supplierId, contacts }: { supplierId: string; contacts: ContactRow[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({ resolver: zodResolver(contactSchema), defaultValues: EMPTY });

  const onAdd = handleSubmit(async (values) => {
    setError(null);
    const result = await addContact(supplierId, values);
    if (result.ok) {
      reset(EMPTY);
      router.refresh();
    } else {
      setError(result.error);
    }
  });

  function onDelete(contactId: string) {
    setError(null);
    startTransition(async () => {
      const result = await deleteContact(supplierId, contactId);
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Contacts</CardTitle>
        <CardDescription>People to reach at this supplier. Mark one as primary.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {error && <Alert>{error}</Alert>}

        {contacts.length === 0 ? (
          <EmptyState
            title="No contacts yet"
            description="Add a phone number or email for this supplier below."
          />
        ) : (
          <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {contacts.map((contact) => (
              <li key={contact.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    <span className="truncate">{contact.name}</span>
                    {contact.is_primary && <Badge variant="info">Primary</Badge>}
                  </p>
                  <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {[contact.role, contact.phone, contact.email].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pending}
                  onClick={() => onDelete(contact.id)}
                  aria-label={`Remove contact ${contact.name}`}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={onAdd} noValidate className="grid gap-4 sm:grid-cols-2" aria-label="Add a contact">
          <FormField id="contactName" label="Name" error={errors.name?.message}>
            <Input
              id="contactName"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={describedBy("contactName", Boolean(errors.name))}
              disabled={isSubmitting}
              {...register("name")}
            />
          </FormField>
          <FormField id="contactRole" label="Role" error={errors.role?.message}>
            <Input
              id="contactRole"
              placeholder="Owner, manager..."
              disabled={isSubmitting}
              {...register("role")}
            />
          </FormField>
          <FormField id="contactPhone" label="Phone" error={errors.phone?.message}>
            <Input
              id="contactPhone"
              inputMode="tel"
              aria-invalid={Boolean(errors.phone)}
              disabled={isSubmitting}
              {...register("phone")}
            />
          </FormField>
          <FormField id="contactEmail" label="Email" error={errors.email?.message}>
            <Input
              id="contactEmail"
              type="email"
              aria-invalid={Boolean(errors.email)}
              disabled={isSubmitting}
              {...register("email")}
            />
          </FormField>
          <div className="sm:col-span-2">
            <CheckboxField
              id="contactPrimary"
              label="Primary contact"
              disabled={isSubmitting}
              {...register("isPrimary")}
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Adding..." : "Add contact"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
