import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import { ContactEmail } from "@/components/app/legal/LegalPage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { CONTACT_TOPICS, MESSAGE_MAX, type ContactTopic } from "@/lib/contact";
import { sendContactMessage } from "@/lib/contact.functions";

const DESCRIPTION = "Report a problem, share an idea or ask about your Waypoint account.";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact | Waypoint" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Contact | Waypoint" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
  }),
  component: ContactPage,
});

const FIELD = "mt-2 w-full rounded-lg border border-input bg-card px-4 text-body";

function ContactPage() {
  const { user } = useAuth();
  const [topic, setTopic] = useState<ContactTopic>("problem");
  const [name, setName] = useState("");
  const [typedEmail, setTypedEmail] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const done = useRef<HTMLHeadingElement>(null);
  // Signed-in travelers start with their account's address; they can change it.
  const email = typedEmail ?? user?.email ?? "";

  useEffect(() => {
    if (sent) done.current?.focus();
  }, [sent]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 10) {
      setError("Write a little more so we can help: at least 10 characters.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await sendContactMessage({
        data: { topic, name: name.trim(), email: email.trim(), message: message.trim(), website },
      });
      if (res.ok) {
        setSent(true);
        setMessage("");
      } else setError(res.error);
    } catch {
      setError("Your message couldn't be sent. Check your connection and the email you typed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-container pt-8 pb-16 sm:pt-16">
      <h1 className="title-display text-large-title">Contact</h1>
      <p className="mt-2 max-w-[34rem] text-body text-muted-foreground">
        Report a problem, share an idea or ask about your account.
      </p>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,34rem)_minmax(0,20rem)] lg:gap-16">
        {sent ? (
          <section className="surface-card p-6" aria-labelledby="sent-title">
            <h2
              ref={done}
              id="sent-title"
              tabIndex={-1}
              className="title-display text-title-1 outline-none"
            >
              Message sent
            </h2>
            <p className="mt-2 text-body">We'll reply to {email.trim()}.</p>
            <Button variant="outline" className="mt-6" onClick={() => setSent(false)}>
              Send another message
            </Button>
          </section>
        ) : (
          <form onSubmit={submit} className="space-y-6">
            <div>
              <Label htmlFor="contact-topic">What is it about?</Label>
              <select
                id="contact-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value as ContactTopic)}
                className={`${FIELD} h-11`}
              >
                {CONTACT_TOPICS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <div>
                <Label htmlFor="contact-name">Name (optional)</Label>
                <Input
                  id="contact-name"
                  autoComplete="name"
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-2 h-11 bg-card"
                />
              </div>
              <div>
                <Label htmlFor="contact-email">Email</Label>
                <Input
                  id="contact-email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={320}
                  value={email}
                  onChange={(e) => setTypedEmail(e.target.value)}
                  className="mt-2 h-11 bg-card"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="contact-message">Message</Label>
              <textarea
                id="contact-message"
                required
                rows={7}
                maxLength={MESSAGE_MAX}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "contact-error" : "contact-hint"}
                className={`${FIELD} py-2`}
              />
              <p id="contact-hint" className="mt-2 text-footnote text-muted-foreground">
                For a problem, say which page it was on and what you expected. Leave out passwords,
                card numbers and booking confirmations.
              </p>
            </div>
            <div hidden>
              <label htmlFor="contact-website">Website</label>
              <input
                id="contact-website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>
            {error && (
              <p id="contact-error" role="alert" className="text-body text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" loading={busy}>
              Send message
            </Button>
          </form>
        )}

        <aside>
          <h2 className="title-display text-title-2">Other ways</h2>
          <ul className="mt-2 text-body">
            <li className="border-t border-separator py-4">
              <p className="font-semibold">Email</p>
              <p className="mt-1 break-words">
                <ContactEmail />
              </p>
            </li>
            <li className="border-t border-separator py-4">
              <p className="font-semibold">Your data</p>
              <p className="mt-1 text-muted-foreground">
                Download it or delete your account on your{" "}
                <Link to="/profile" className="text-primary underline underline-offset-2">
                  profile
                </Link>
                .
              </p>
            </li>
            <li className="border-t border-separator py-4">
              <p className="font-semibold">Bookings and refunds</p>
              <p className="mt-1 text-muted-foreground">
                Waypoint never books or takes payment. Contact the company you booked with.
              </p>
            </li>
          </ul>
          <p className="mt-4 text-footnote text-muted-foreground">
            We keep your message for up to 12 months, only to answer it. See the{" "}
            <Link to="/privacy" className="text-primary underline underline-offset-2">
              Privacy Policy
            </Link>
            .
          </p>
        </aside>
      </div>
    </div>
  );
}
