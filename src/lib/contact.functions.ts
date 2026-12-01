import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { contactSchema } from "@/lib/contact";

const FAILED = "Your message couldn't be sent. Try again, or use the email address on this page.";

/** Saves a message from the Contact page. Open to everyone, so it is limited per visitor and per day. */
export const sendContactMessage = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => contactSchema.parse(data))
  .handler(async ({ data }) => {
    // A bot filled the hidden field: look successful and keep nothing.
    if (data.website) return { ok: true as const };
    const [{ takeLocal }, { supabaseAdmin }] = await Promise.all([
      import("./rate-limit.server"),
      import("@/integrations/supabase/client.server"),
    ]);
    // Vercel sets this header itself. It is only held in memory for an hour, never stored.
    const visitor = getRequest()?.headers.get("x-real-ip") ?? "unknown";
    const limited = takeLocal(visitor, "contact");
    if (limited) return { ok: false as const, error: limited };
    try {
      const { data: result, error } = await supabaseAdmin.rpc("add_contact_message", {
        p_topic: data.topic,
        p_name: data.name,
        p_email: data.email,
        p_message: data.message,
      });
      if (error || result !== "ok") {
        // Never log the message or the address, only why it failed.
        console.error("contact message not saved:", error?.message ?? result);
        return { ok: false as const, error: FAILED };
      }
      return { ok: true as const };
    } catch (err) {
      console.error("contact message not saved:", (err as Error)?.message);
      return { ok: false as const, error: FAILED };
    }
  });
