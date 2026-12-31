import type { User } from "@netlify/identity";

/**
 * Who has Pro. Until payments exist this is given by hand: the role "pro" on the account in Netlify Identity,
 * or the email in HALVER_PRO_EMAILS. Sign-ups must confirm their email, so an address cannot be claimed by someone else.
 */
export function hasPro(user: Pick<User, "email" | "roles"> | null): boolean {
  if (!user) return false;
  const listed = (process.env.HALVER_PRO_EMAILS ?? "").split(/[,\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  return Boolean(user.roles?.includes("pro")) || Boolean(user.email && listed.includes(user.email.toLowerCase()));
}
