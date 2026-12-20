import { z } from "zod";

export const registrationSchema = z
  .object({
    email: z.string().email().optional(),
    phone: z
      .string()
      .regex(/^\+92\d{10}$/)
      .optional(),
  })
  .refine(
    (value) => Boolean(value.email || value.phone),
    "Email or phone is required",
  );
