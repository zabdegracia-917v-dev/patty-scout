/**
 * Who may approve, reject, revise or restore the playbook (Growth spec: "Fix gate · Growth
 * lead"). Event decisions stay open to the whole team (gate G1).
 *
 * `SCOUT_GROWTH_LEAD_EMAILS` holds the lead's sign-in emails, comma-separated. It is read on
 * each request. When it is empty nobody may approve, so a missing setting fails closed rather
 * than letting any signed-in person change the rules.
 */
export function growthLeadEmails(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.SCOUT_GROWTH_LEAD_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isGrowthLead(email: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const leads = growthLeadEmails(env);
  return leads.length > 0 && leads.includes(email.trim().toLowerCase());
}

/** The 403 message to show, or null when the person may approve. */
export function growthLeadRefusal(email: string, env: NodeJS.ProcessEnv = process.env): string | null {
  if (isGrowthLead(email, env)) return null;
  return growthLeadEmails(env).length === 0
    ? 'No growth lead is set, so nobody can approve playbook changes yet. Set SCOUT_GROWTH_LEAD_EMAILS.'
    : 'Only the growth lead can approve, reject, revise or restore playbook changes.';
}
