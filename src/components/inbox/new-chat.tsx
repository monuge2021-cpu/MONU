"use client";

import { useEffect, useRef, useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { openConversation } from "@/lib/whatsapp/open-conversation";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ContactForm } from "@/components/contacts/contact-form";
import type { Contact, Conversation } from "@/types";

type Choice = Pick<Contact, "id" | "name" | "phone">;

export function NewChat({ onSelect }: { onSelect: (conversation: Conversation) => void }) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const [choices, setChoices] = useState<Choice[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const db = createClient();
    async function load() {
      setLoading(true);
      setError("");
      try {
        let request = db.from("contacts").select("id,name,phone").order("name").order("phone").limit(50);
        const term = query.trim();
        if (term) {
          const field = /^[+0-9 ()-]+$/.test(term) ? "phone" : "name";
          const pattern = term.replace(/[\\%_]/g, "\\$&");
          request = request.ilike(field, `%${pattern}%`);
        }
        const { data, error } = await request;
        if (error) throw error;
        if (!cancelled) setChoices(data ?? []);
      } catch {
        if (!cancelled) { setChoices([]); setError("Could not load contacts. Reopen New chat to retry."); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [open, query]);

  async function select(contact: Choice) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const db = createClient();
      const { data: { user } } = await db.auth.getUser();
      if (!user) throw new Error("Sign in to open a chat.");
      const conversation = await openConversation(db, user.id, contact.id);
      onSelect(conversation);
      setOpen(false);
    } catch {
      setError("Could not open this chat. Check your connection and try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <>
    <Button size="sm" variant="outline" onClick={() => { setQuery(""); setOpen(true); }}>
      <MessageSquarePlus size={16} /> New chat
    </Button>
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>New chat</DialogTitle>
          <DialogDescription>Choose a contact to open their conversation.</DialogDescription>
        </DialogHeader>
        <Input aria-label="Find a contact" placeholder="Search by name or phone" value={query} onChange={e => setQuery(e.target.value)} />
        <div className="max-h-72 overflow-y-auto" aria-busy={loading || busy}>
          {error && <p role="alert">{error}</p>}
          {loading ? <p>Loading contacts…</p> : choices.map(c =>
            <button key={c.id} disabled={busy} onClick={() => void select(c)} className="block w-full rounded-md px-2 py-2 text-left hover:bg-muted">
              <strong>{c.name || c.phone}</strong>{c.name && <span className="block text-sm text-muted-foreground">{c.phone}</span>}
            </button>)}
          {!error && !loading && choices.length === 0 && <p>No matching contacts.</p>}
        </div>
        <Button variant="outline" disabled={busy} onClick={() => { setOpen(false); setAdding(true); }}>Add contact</Button>
      </DialogContent>
    </Dialog>
    <ContactForm open={adding} onOpenChange={setAdding} onSaved={() => { setQuery(""); setOpen(true); }} />
  </>;
}
