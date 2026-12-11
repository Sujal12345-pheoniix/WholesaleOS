import { z } from "zod";

export const loginSchema = z.object({
  email: z.email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Enter your password.").max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your name.").max(120, "Keep the name under 120 characters."),
});

export type ProfileInput = z.infer<typeof profileSchema>;
