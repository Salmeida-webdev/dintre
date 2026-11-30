const UPSTREAM = "https://dintre-api.syntra-b2b.workers.dev";
const profiles = {
  rh: { employeeId: "emp-001" },
  gestor: { employeeId: "emp-002" },
  colaborador: { employeeId: "emp-004" },
};
const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
const fail = (message, status = 400) => json({ error: message }, status);
const digest = async (value) => {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
};
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/session" && request.method === "POST") {
      const origin = request.headers.get("Origin");
      if (origin && origin !== "https://dintre.netlify.app") return fail("Origem inválida.", 403);
      try {
        const body = await request.json();
        const role = body?.role;
        const profile = profiles[role];
        if (!profile) return fail("Perfil de acesso inválido.");
        const employee = await env.DB.prepare(
          "SELECT id,name,email,title,avatar FROM employees WHERE id=?"
        ).bind(profile.employeeId).first();
        if (!employee) return fail("Perfil indisponível.", 500);
        const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
        const token = Array.from(tokenBytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
        const stamp = new Date().toISOString();
        const sessionId = crypto.randomUUID();
        await env.DB.prepare(
          "INSERT INTO sessions (id,token_hash,role,employee_id,expires_at,created_at) VALUES (?,?,?,?,?,?)"
        ).bind(sessionId, await digest(token), role, profile.employeeId, Date.now() + 8 * 60 * 60 * 1000, stamp).run();
        await env.DB.prepare(
          "INSERT INTO audit_logs (actor_id,actor_name,actor_role,action,entity_type,entity_id,summary,created_at) VALUES (?,?,?,?,?,?,?,?)"
        ).bind(employee.id, employee.name, role, "sign_in", "session", crypto.randomUUID(),
          `Entrou no ambiente como ${role === "rh" ? "RH" : role === "gestor" ? "gestor" : "colaborador"}.`, stamp).run();
        return json({ user: { ...employee, role } }, 200, {
          "Set-Cookie": `__Host-dintre-demo=${token}; Max-Age=28800; Path=/; HttpOnly; Secure; SameSite=Strict`,
        });
      } catch {
        return fail("Não foi possível iniciar a sessão.", 500);
      }
    }
    const target = new URL(request.url);
    target.hostname = new URL(UPSTREAM).hostname;
    return fetch(new Request(target, request));
  },
};
