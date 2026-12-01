import { z } from "zod";

/** What a message is about; the same ids the database accepts (migration 0007). */
export const CONTACT_TOPICS = [
  { id: "problem", label: "Something isn't working" },
  { id: "idea", label: "An idea or feedback" },
  { id: "account", label: "My account or my data" },
  { id: "other", label: "Something else" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["id"];

export const MESSAGE_MAX = 4000;

export const contactSchema = z.object({
  topic: z.enum(CONTACT_TOPICS.map((t) => t.id) as [ContactTopic, ...ContactTopic[]]),
  name: z.string().trim().max(100),
  email: z.email().max(320),
  message: z.string().trim().min(10).max(MESSAGE_MAX),
  /** Hidden from people; only bots fill it in. */
  website: z.string().max(500),
});

export type ContactInput = z.infer<typeof contactSchema>;
