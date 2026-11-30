import { env } from "cloudflare:workers";

export const dynamic = "force-dynamic";

type Role = "rh" | "gestor" | "colaborador";
type DemoUser = { id: string; name: string; email: string; role: Role; title: string; avatar: string | null };
type Session = { id: string; role: Role; employee_id: string; name: string; title: string; avatar: string | null };
type Row = Record<string, unknown>;

// Secure host-prefixed cookies are used over HTTPS. The local Sites preview
// runs over HTTP, so it needs a non-prefixed cookie that the browser can send.
const cookieName = (request: Request) => new URL(request.url).protocol === "https:" ? "__Host-dintre-demo" : "dintre-demo";
const demoProfiles: Record<Role, { employeeId: string; email: string }> = {
  rh: { employeeId: "emp-001", email: "helena@dintre.demo" },
  gestor: { employeeId: "emp-002", email: "ricardo@dintre.demo" },
  colaborador: { employeeId: "emp-004", email: "davi@dintre.demo" },
};
const now = () => new Date().toISOString();
const day = (offset = 0) => {
  const value = new Date();
  value.setUTCDate(value.getUTCDate() + offset);
  return value.toISOString().slice(0, 10);
};
const json = (data: unknown, status = 200, headers?: HeadersInit) => {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return Response.json(data, { status, headers: responseHeaders });
};
const fail = (message: string, status = 400) => json({ error: message }, status);
const id = () => crypto.randomUUID();
const db = () => {
  if (!env.DB) throw new Error("D1 binding DB indisponível.");
  return env.DB;
};
const prep = (sql: string, ...values: unknown[]) => db().prepare(sql).bind(...values);
async function all<T extends Row = Row>(sql: string, ...values: unknown[]) {
  const result = await prep(sql, ...values).all<T>();
  return result.results ?? [];
}
async function first<T extends Row = Row>(sql: string, ...values: unknown[]) {
  return (await prep(sql, ...values).first<T>()) ?? null;
}
async function run(sql: string, ...values: unknown[]) {
  return prep(sql, ...values).run();
}
async function recordAudit(actor: Session, action: string, entity: string, entityId: string, summary: string) {
  await run(
    "INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    actor.id, actor.name, actor.role, action, entity, entityId, summary.slice(0, 280), now(),
  );
}
function readCookie(request: Request, name: string) {
  return request.headers.get("Cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(name + "="))?.slice(name.length + 1) ?? null;
}
async function digest(token: string) {
  const bytes = new TextEncoder().encode(token);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, "0")).join("");
}
async function currentSession(request: Request): Promise<Session | null> {
  // Keep session credentials in an HttpOnly cookie, outside JavaScript access.
  const token = readCookie(request, cookieName(request));
  if (!token) return null;
  const tokenHash = await digest(token);
  const session = await first<Session & { expires_at: number }>(
    "SELECT s.employee_id AS id, s.role, s.employee_id, e.name, e.title, e.avatar, s.expires_at FROM sessions s JOIN employees e ON e.id = s.employee_id WHERE s.token_hash = ?",
    tokenHash,
  );
  if (!session || session.expires_at < Date.now()) {
    if (session) await run("DELETE FROM sessions WHERE token_hash = ?", tokenHash);
    return null;
  }
  return session;
}
let seedPromise: Promise<void> | null = null;
async function ensureDemoSeeded() {
  if (!seedPromise) {
    seedPromise = seedDemo().catch((error) => { seedPromise = null; throw error; });
  }
  return seedPromise;
}
async function seedDemo() {
  const existing = await first<{ total: number }>("SELECT COUNT(*) AS total FROM employees");
  if ((existing?.total ?? 0) > 0) return;
  const stamp = now();
  const people = [
    ["emp-001","Helena Martins","helena@dintre.demo","Gerente de Pessoas","Pessoas",null,"CLT","2022-03-14","Ativa","São Paulo","/images/people/helena.webp","rh"],
    ["emp-002","Ricardo Nunes","ricardo@dintre.demo","Líder de Operações","Operações","emp-001","CLT","2021-08-02","Ativa","São Paulo","/images/people/ricardo.webp","gestor"],
    ["emp-003","Mei Tanaka","mei@dintre.demo","Especialista de Produto","Produto","emp-002","CLT","2023-05-22","Ativa","São Paulo","/images/people/mei.webp",null],
    ["emp-004","Davi Santos","davi@dintre.demo","Analista de Dados","Tecnologia","emp-002","CLT","2026-11-24","Em onboarding","Recife","/images/people/davi.webp","colaborador"],
    ["emp-005","Lara Pires","lara@dintre.demo","Designer de Produto","Produto","emp-002","CLT","2024-02-11","Ativa","Recife",null,null],
    ["emp-006","João Viana","joao@dintre.demo","Analista Financeiro","Financeiro","emp-001","CLT","2022-09-19","Ativa","São Paulo",null,null],
    ["emp-007","Nina Costa","nina@dintre.demo","Assistente de Operações","Operações","emp-002","Estágio","2025-07-07","Ativa","Recife",null,null],
    ["emp-008","Caio Freire","caio@dintre.demo","Analista de Suporte","Tecnologia","emp-002","CLT","2023-11-06","Em desligamento","São Paulo",null,null],
    ["emp-009","Bia Azevedo","bia@dintre.demo","Analista de Marketing","Marketing","emp-001","CLT","2024-06-17","Ativa","Recife",null,null],
    ["emp-010","Pedro Ramos","pedro@dintre.demo","Executivo de Contas","Comercial","emp-002","PJ","2024-10-03","Ativa","São Paulo",null,null],
  ];
  const inserts = people.map((p) => prep(
    "INSERT OR IGNORE INTO employees (id,name,email,title,department,manager_id,contract_type,hired_at,status,location,avatar,demo_role,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    ...p, stamp, stamp,
  ));
  const onboarding = [
    ["on-01","emp-004","Confirmar dados profissionais","Admissão","colaborador",day(1),"Concluída",day(-2),stamp],
    ["on-02","emp-004","Conhecer a equipe e os canais","Cultura","gestor",day(1),"Em andamento",null,stamp],
    ["on-03","emp-004","Ativar acessos internos","Acessos","rh",day(2),"Pendente",null,stamp],
    ["on-04","emp-004","Primeiro encontro com o gestor","Integração","gestor",day(-1),"Atrasada",null,stamp],
    ["on-05","emp-004","Ler o guia de segurança da informação","Treinamento","colaborador",day(4),"Pendente",null,stamp],
  ];
  inserts.push(...onboarding.map((p) => prep(
    "INSERT OR IGNORE INTO onboarding_tasks (id,employee_id,title,category,owner_role,due_at,status,completed_at,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
    ...p,
  )));
  const admissionsData = [
    ["adm-01","emp-004","Onboarding em andamento",day(-6),40,"emp-001",stamp],
    ["adm-02","emp-009","Concluída",day(-890),100,"emp-001",stamp],
  ];
  inserts.push(...admissionsData.map((p) => prep(
    "INSERT OR IGNORE INTO admissions (id,employee_id,status,start_date,progress,owner_id,created_at) VALUES (?,?,?,?,?,?,?)",
    ...p,
  )));
  const requestRows = [
    ["req-01","emp-003","Férias","Planejamento de descanso", "Gostaria de programar 10 dias de férias para dezembro.",day(20),day(29),"Pendente","emp-002",null,day(-1),stamp],
    ["req-02","emp-004","Ajuste de ponto","Correção de registro de entrada","A marcação de entrada do dia anterior não apareceu no espelho de jornada.",day(-1),null,"Pendente","emp-002",null,day(0),stamp],
    ["req-03","emp-006","Declaração","Declaração de vínculo","Solicito uma declaração simples de vínculo.",null,null,"Aprovada","emp-001","Solicitação conferida e aprovada.",day(-4),day(-3)],
    ["req-04","emp-007","Ausência","Ausência planejada","Consulta médica no período da manhã.",day(2),null,"Devolvida","emp-002","Inclua o período previsto para facilitar o planejamento da equipe.",day(-6),day(-5)],
  ];
  inserts.push(...requestRows.map((p) => prep(
    "INSERT OR IGNORE INTO requests (id,employee_id,type,title,details,start_date,end_date,status,reviewer_id,decision_reason,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    ...p,
  )));
  const docs = [
    ["doc-01","emp-004","Termo de confidencialidade","Admissão",day(30),"A revisar",0,"Documento em PDF",stamp],
    ["doc-02","emp-003","Comprovante de endereço","Cadastro",day(9),"Vence em breve",0,"Documento em PDF",stamp],
    ["doc-03","emp-006","Dados bancários (restrito)","Dados sensíveis",day(120),"Válido",1,"Documento restrito",stamp],
    ["doc-04","emp-002","Política de segurança assinada","Políticas",day(-4),"Vencido",0,"Documento em PDF",stamp],
    ["doc-05","emp-005","Termo de uso de equipamentos","Equipamentos",day(90),"Válido",0,"Documento em PDF",stamp],
    ["doc-06","emp-003","Acordo de trabalho","Contrato",day(300),"Válido",1,"Documento restrito",stamp],
  ];
  inserts.push(...docs.map((p) => prep(
    "INSERT OR IGNORE INTO documents (id,employee_id,name,category,expires_on,status,restricted,file_label,updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
    ...p,
  )));
  const training = [
    ["tr-01","emp-003","Privacidade e proteção de dados","Obrigatório",day(-2),"Atrasado","18 min","/images/stories/aprendizado.webp",null,stamp],
    ["tr-02","emp-004","Boas-vindas à Dintre","Integração",day(3),"Em andamento","12 min","/images/stories/boas-vindas.webp",null,stamp],
    ["tr-03","emp-002","Liderança com clareza","Liderança",day(5),"Pendente","25 min","/images/stories/cultura-time.webp",null,stamp],
    ["tr-04","emp-001","Ciclo de feedback","Pessoas",day(-8),"Concluído","20 min","/images/stories/conquistas.webp",day(-9),stamp],
    ["tr-05","emp-006","Ética e conduta","Obrigatório",day(7),"Pendente","15 min","/images/stories/cultura-time.webp",null,stamp],
  ];
  inserts.push(...training.map((p) => prep(
    "INSERT OR IGNORE INTO training_assignments (id,employee_id,title,category,due_at,status,duration,image_path,completed_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
    ...p,
  )));
  const attendanceRows: unknown[][] = [];
  for (const [employeeId, times, status] of [
    ["emp-003", [["09:02","18:01"],["09:00","18:05"],["08:57","18:10"],["09:16","18:00"],["09:01",""]], "Regular"],
    ["emp-004", [["09:08","18:00"],["09:03",""],["","","Aguardando correção"]], "Regular"],
    ["emp-002", [["08:52","18:14"],["08:55","18:03"],["09:04","18:08"]], "Regular"],
  ] as [string, string[][], string][]) {
    times.forEach((time, index) => attendanceRows.push([
      `att-${employeeId}-${index+1}`, employeeId, day(index-4), time[0] || null,
      time[1] || null, time[2] || status, null, stamp,
    ]));
  }
  inserts.push(...attendanceRows.map((p) => prep(
    "INSERT OR IGNORE INTO attendance (id,employee_id,work_date,check_in,check_out,status,correction_reason,created_at) VALUES (?,?,?,?,?,?,?,?)",
    ...p,
  )));
  const announcementsData = [
    ["news-01","Uma chegada que merece boas-vindas","Pessoas","Davi começou a jornada com o time de Tecnologia. Passe no canal #boas-vindas para deixar uma mensagem.","/images/stories/boas-vindas.webp","todos",stamp],
    ["news-02","O jeito Dintre de construir em conjunto","Cultura","A colaboração melhora quando a gente compartilha contexto, escuta diferentes pontos de vista e fecha os próximos passos.","/images/stories/cultura-time.webp","todos",day(-1)],
    ["news-03","Trilha de aprendizagem do mês","Aprendizagem","Novas orientações sobre segurança, privacidade e boas práticas já estão disponíveis na área de treinamentos.","/images/stories/aprendizado.webp","todos",day(-2)],
  ];
  inserts.push(...announcementsData.map((p) => prep(
    "INSERT OR IGNORE INTO announcements (id,title,category,body,image_path,audience,published_at) VALUES (?,?,?,?,?,?,?)",
    ...p,
  )));
  const policyRows = [
    ["pol-01","Guia de convivência e colaboração","Cultura","Acordos simples para uma rotina respeitosa, inclusiva e colaborativa. Consulte a versão oficial da organização antes de aplicar estas orientações.","todos",stamp],
    ["pol-02","Boas práticas de segurança","Segurança","Proteja acessos, use somente canais aprovados e relate qualquer dúvida ao time responsável.","todos",day(-2)],
    ["pol-03","Fluxo de solicitações internas","Operação","Pedidos devem trazer contexto e período quando aplicável. A decisão fica registrada com responsável e justificativa.","todos",day(-5)],
  ];
  inserts.push(...policyRows.map((p) => prep(
    "INSERT OR IGNORE INTO policies (id,title,category,body,audience,updated_at) VALUES (?,?,?,?,?,?)",
    ...p,
  )));
  const offboardingId = "off-01";
  inserts.push(prep(
    "INSERT OR IGNORE INTO offboardings (id,employee_id,status,start_date,due_at,reason_demo,created_at) VALUES (?,?,?,?,?,?,?)",
    offboardingId,"emp-008","Em andamento",day(-3),day(4),"Encerramento de vínculo",stamp,
  ));
  const offboardingRows = [
    ["offtask-01",offboardingId,"Conversa de encerramento","rh",day(0),"Concluída",day(-1)],
    ["offtask-02",offboardingId,"Devolver equipamento corporativo","colaborador",day(2),"Pendente",null],
    ["offtask-03",offboardingId,"Revogar acessos internos","rh",day(3),"Pendente",null],
    ["offtask-04",offboardingId,"Registrar passagem de atividades","gestor",day(4),"Pendente",null],
  ];
  inserts.push(...offboardingRows.map((p) => prep(
    "INSERT OR IGNORE INTO offboarding_tasks (id,offboarding_id,title,owner_role,due_at,status,completed_at) VALUES (?,?,?,?,?,?,?)",
    ...p,
  )));
  const rules = [
    ["rule-docs","Documentos próximos do vencimento",14,1,"Avisar quando a validade estiver dentro do intervalo configurado.",stamp],
    ["rule-tasks","Tarefas de jornada atrasadas",0,1,"Sinalizar tarefas pendentes cuja data já passou.",stamp],
    ["rule-training","Treinamentos obrigatórios atrasados",0,1,"Sinalizar atribuições obrigatórias pendentes após o prazo.",stamp],
  ];
  inserts.push(...rules.map((p) => prep(
    "INSERT OR IGNORE INTO automation_rules (id,name,threshold_days,enabled,explanation,updated_at) VALUES (?,?,?,?,?,?)",
    ...p,
  )));
  inserts.push(prep(
    "INSERT INTO audit_logs (actor_id,actor_name,actor_role,action,entity_type,entity_id,summary,created_at) VALUES (?,?,?,?,?,?,?,?)",
    "system","Sistema Dintre","system","seed","database","base-inicial","Base inicial carregada.",stamp,
  ));
  await db().batch(inserts);
}
function employeeScope(user: Session) {
  if (user.role === "rh") return { sql: "", params: [] as unknown[] };
  if (user.role === "gestor") return { sql: "employee_id IN (SELECT id FROM employees WHERE id = ? OR manager_id = ?)", params: [user.id, user.id] };
  return { sql: "employee_id = ?", params: [user.id] };
}
async function visible(request: Request) {
  await ensureDemoSeeded();
  const session = await currentSession(request);
  return session;
}
async function getBootstrap(user: Session) {
  const scope = employeeScope(user);
  const where = scope.sql ? `WHERE ${scope.sql}` : "";
  const params = scope.params;
  const employeesRows = user.role === "rh"
    ? await all("SELECT * FROM employees ORDER BY CASE status WHEN 'Em onboarding' THEN 0 WHEN 'Em desligamento' THEN 1 ELSE 2 END, name")
    : user.role === "gestor"
      ? await all("SELECT * FROM employees WHERE id = ? OR manager_id = ? ORDER BY name", user.id, user.id)
      : await all("SELECT * FROM employees WHERE id = ?", user.id);
  const requestsRows = await all(`SELECT r.*, e.name AS employee_name, e.title AS employee_title, e.department, e.avatar, e.manager_id FROM requests r JOIN employees e ON e.id = r.employee_id ${where ? "WHERE "+scope.sql.replaceAll("employee_id","r.employee_id") : ""} ORDER BY CASE r.status WHEN 'Pendente' THEN 0 ELSE 1 END, r.created_at DESC`, ...params);
  const admissionRows = await all(`SELECT a.*, e.name AS employee_name, e.title AS employee_title, e.department, e.avatar FROM admissions a JOIN employees e ON e.id = a.employee_id ${where ? "WHERE "+scope.sql.replaceAll("employee_id","a.employee_id") : ""} ORDER BY a.start_date DESC`, ...params);
  const taskRows = await all(`SELECT t.*, e.name AS employee_name, e.avatar FROM onboarding_tasks t JOIN employees e ON e.id = t.employee_id ${where ? "WHERE "+scope.sql.replaceAll("employee_id","t.employee_id") : ""} ORDER BY CASE t.status WHEN 'Atrasada' THEN 0 WHEN 'Pendente' THEN 1 ELSE 2 END, t.due_at`, ...params);
  const documentRows = await all(`SELECT d.*, e.name AS employee_name, e.avatar FROM documents d JOIN employees e ON e.id = d.employee_id ${user.role === "rh" ? "" : user.role === "gestor" ? "WHERE (d.employee_id IN (SELECT id FROM employees WHERE id = ? OR manager_id = ?)) AND (d.restricted = 0 OR d.employee_id = ?)" : "WHERE d.employee_id = ?"} ORDER BY CASE d.status WHEN 'Vencido' THEN 0 WHEN 'Vence em breve' THEN 1 ELSE 2 END, d.expires_on`,
    ...(user.role === "rh" ? [] : user.role === "gestor" ? [user.id,user.id,user.id] : [user.id]));
  const trainingRows = await all(`SELECT t.*, e.name AS employee_name, e.avatar FROM training_assignments t JOIN employees e ON e.id = t.employee_id ${where ? "WHERE "+scope.sql.replaceAll("employee_id","t.employee_id") : ""} ORDER BY CASE t.status WHEN 'Atrasado' THEN 0 WHEN 'Em andamento' THEN 1 ELSE 2 END, t.due_at`, ...params);
  const attendanceRows = await all(`SELECT a.*, e.name AS employee_name, e.avatar FROM attendance a JOIN employees e ON e.id = a.employee_id ${where ? "WHERE "+scope.sql.replaceAll("employee_id","a.employee_id") : ""} ORDER BY a.work_date DESC`, ...params);
  const offboardingRows = await all(`SELECT o.*, e.name AS employee_name, e.title AS employee_title, e.department, e.avatar FROM offboardings o JOIN employees e ON e.id = o.employee_id ${where ? "WHERE "+scope.sql.replaceAll("employee_id","o.employee_id") : ""} ORDER BY o.due_at`, ...params);
  const offboardingTaskRows = user.role === "rh"
    ? await all("SELECT * FROM offboarding_tasks ORDER BY due_at")
    : user.role === "gestor"
      ? await all("SELECT t.* FROM offboarding_tasks t JOIN offboardings o ON o.id = t.offboarding_id WHERE o.employee_id IN (SELECT id FROM employees WHERE id = ? OR manager_id = ?) ORDER BY t.due_at", user.id,user.id)
      : await all("SELECT t.* FROM offboarding_tasks t JOIN offboardings o ON o.id = t.offboarding_id WHERE o.employee_id = ? ORDER BY t.due_at", user.id);
  const audience = user.role === "rh" ? "rh" : user.role === "gestor" ? "gestores" : "colaboradores";
  const announcementRows = await all("SELECT * FROM announcements WHERE audience IN ('todos', ?) ORDER BY published_at DESC", audience);
  const policyRows = await all("SELECT * FROM policies WHERE audience IN ('todos', ?) ORDER BY updated_at DESC", audience);
  const auditRows = user.role === "rh"
    ? await all("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 80")
    : user.role === "gestor"
      ? await all("SELECT * FROM audit_logs WHERE entity_id IN (SELECT id FROM employees WHERE id = ? OR manager_id = ?) ORDER BY created_at DESC LIMIT 40", user.id,user.id)
      : await all("SELECT * FROM audit_logs WHERE actor_id = ? ORDER BY created_at DESC LIMIT 20", user.id);
  const configuredRules = await all("SELECT * FROM automation_rules ORDER BY id");
  const rules = user.role === "rh" ? configuredRules : [];
  const ruleFor = (key: string) => configuredRules.find((item) => item.id === key);
  const ruleIsOn = (key: string) => Number(ruleFor(key)?.enabled ?? 0) === 1;
  const thresholdFor = (key: string) => Number(ruleFor(key)?.threshold_days ?? 0);
  const daysUntil = (value: unknown) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    return Math.ceil((Date.parse(value + "T12:00:00Z") - Date.parse(day() + "T12:00:00Z")) / 86400000);
  };
  const totalActive = user.role === "colaborador" ? employeesRows.length : employeesRows.filter((employee) => employee.status === "Ativa").length;
  const pendingRequests = requestsRows.filter((item) => item.status === "Pendente").length;
  const alerts: Row[] = [];
  for (const doc of documentRows) {
    const status = String(doc.status);
    const days = daysUntil(doc.expires_on);
    const needsReview = status === "A revisar" || status === "Vencido" || (days !== null && days >= 0 && days <= thresholdFor("rule-docs"));
    if (ruleIsOn("rule-docs") && needsReview) alerts.push({ id: `doc-alert-${doc.id}`, type: "document", title: String(doc.name), employee: String(doc.employee_name), reason: status === "Vencido" ? "A validade informada já passou." : status === "A revisar" ? "O documento está aguardando conferência do RH." : `Vence em ${doc.expires_on}, dentro da janela configurada de ${thresholdFor("rule-docs")} dias.`, status });
  }
  if (ruleIsOn("rule-tasks")) for (const task of taskRows.filter((item) => item.status !== "Concluída" && daysUntil(item.due_at) !== null && Number(daysUntil(item.due_at)) <= thresholdFor("rule-tasks"))) alerts.push({ id: `task-alert-${task.id}`, type: "task", title: String(task.title), employee: String(task.employee_name), reason: `Prazo previsto para ${task.due_at}; a etapa ainda não foi concluída.`, status: daysUntil(task.due_at)! < 0 ? "Atrasada" : "Pendente" });
  if (ruleIsOn("rule-training")) for (const training of trainingRows.filter((item) => item.category === "Obrigatório" && item.status !== "Concluído" && daysUntil(item.due_at) !== null && Number(daysUntil(item.due_at)) <= thresholdFor("rule-training"))) alerts.push({ id: `training-alert-${training.id}`, type: "training", title: String(training.title), employee: String(training.employee_name), reason: `Treinamento obrigatório com prazo em ${training.due_at} ainda sem conclusão.`, status: daysUntil(training.due_at)! < 0 ? "Atrasado" : String(training.status) });
  const overdueTraining = alerts.filter((item) => item.type === "training").length;
  const expiringDocs = alerts.filter((item) => item.type === "document").length;
  return {
    user,
    employees: employeesRows,
    admissions: admissionRows,
    onboardingTasks: taskRows,
    requests: requestsRows,
    documents: documentRows,
    trainings: trainingRows,
    attendance: attendanceRows,
    offboardings: offboardingRows,
    offboardingTasks: offboardingTaskRows,
    announcements: announcementRows,
    policies: policyRows,
    auditLogs: auditRows,
    rules,
    alerts,
    stats: { totalEmployees: totalActive, admissions: admissionRows.filter((a) => a.status !== "Concluída").length, pendingRequests, overdueTraining, expiringDocs, offboardings: offboardingRows.filter((o) => o.status !== "Concluído").length },
  };
}
function validText(value: unknown, min: number, max: number) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length >= min && trimmed.length <= max ? trimmed : null;
}
function validDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : value;
}
async function action(user: Session, body: Record<string, unknown>) {
  const kind = body.kind;
  if (kind === "request.create") {
    const type = validText(body.type, 2, 32);
    const title = validText(body.title, 4, 90);
    const details = validText(body.details, 8, 600);
    if (!type || !title || !details) return fail("Confira o tipo, o título e os detalhes do pedido.");
    if (!["Férias","Ausência","Atualização cadastral","Declaração","Ajuste de ponto","Outro"].includes(type)) return fail("Tipo de solicitação inválido.");
    const startDate = body.startDate == null || body.startDate === "" ? null : validDate(body.startDate);
    const endDate = body.endDate == null || body.endDate === "" ? null : validDate(body.endDate);
    if (body.startDate && !startDate || body.endDate && !endDate) return fail("Use datas válidas para o período.");
    if (startDate && endDate && endDate < startDate) return fail("A data final não pode ser anterior à inicial.");
    if (user.role === "rh" && typeof body.employeeId === "string") {
      const exists = await first("SELECT id FROM employees WHERE id = ?", body.employeeId);
      if (!exists) return fail("Colaborador não encontrado.", 404);
    }
    const employeeId = user.role === "rh" && typeof body.employeeId === "string" ? body.employeeId : user.id;
    const employee = await first<{ manager_id: string | null }>("SELECT manager_id FROM employees WHERE id = ?", employeeId);
    const requestId = id();
    await run("INSERT INTO requests (id,employee_id,type,title,details,start_date,end_date,status,reviewer_id,decision_reason,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      requestId, employeeId, type, title, details, startDate, endDate, "Pendente", employee?.manager_id ?? "emp-001", null, now(), now());
    await recordAudit(user, "create", "request", requestId, `Abriu uma solicitação: ${title}.`);
    return json({ ok: true, id: requestId });
  }
  if (kind === "request.decide") {
    if (!["rh","gestor"].includes(user.role)) return fail("Seu perfil não pode decidir solicitações.", 403);
    const requestId = validText(body.id, 3, 80);
    const decision = body.decision === "Aprovada" ? "Aprovada" : body.decision === "Devolvida" ? "Devolvida" : null;
    const reason = validText(body.reason, decision === "Devolvida" ? 6 : 0, 240);
    if (!requestId || !decision || (decision === "Devolvida" && !reason)) return fail("Informe a decisão e, ao devolver, uma justificativa.");
    const target = await first<{ employee_id: string; title: string; status: string; manager_id: string | null }>(
      "SELECT r.employee_id,r.title,r.status,e.manager_id FROM requests r JOIN employees e ON e.id=r.employee_id WHERE r.id = ?", requestId);
    if (!target) return fail("Solicitação não encontrada.", 404);
    if (user.role === "gestor" && target.manager_id !== user.id) return fail("Solicitação fora da sua equipe.", 403);
    if (target.status !== "Pendente") return fail("Esta solicitação já foi analisada.", 409);
    await run("UPDATE requests SET status=?, reviewer_id=?, decision_reason=?, updated_at=? WHERE id=?",
      decision, user.id, decision === "Devolvida" ? reason : (reason || "Aprovada após conferência."), now(), requestId);
    await recordAudit(user, decision === "Aprovada" ? "approve" : "return", "request", requestId, `${decision === "Aprovada" ? "Aprovou" : "Devolveu"} “${target.title}”${decision === "Devolvida" ? ` · ${reason}` : ""}.`);
    return json({ ok: true });
  }
  if (kind === "employee.create") {
    if (user.role !== "rh") return fail("Somente RH pode cadastrar colaboradores.", 403);
    const name = validText(body.name, 3, 100);
    const title = validText(body.title, 2, 80);
    const department = validText(body.department, 2, 60);
    const email = validText(body.email, 6, 140);
    const hiredAt = validDate(body.hiredAt);
    const managerId = validText(body.managerId, 3, 80);
    const contractType = ["CLT","PJ","Estágio","Temporário"].includes(String(body.contractType)) ? String(body.contractType) : null;
    if (!name || !title || !department || !email || !hiredAt || !managerId || !contractType || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Preencha os campos obrigatórios com dados válidos.");
    if (!email.endsWith("@dintre.local")) return fail("Use o domínio interno @dintre.local.");
    if (await first("SELECT id FROM employees WHERE email=?", email)) return fail("Já existe um colaborador com este e-mail.", 409);
    const manager = await first("SELECT id FROM employees WHERE id=? AND status='Ativa'", managerId);
    if (!manager) return fail("Selecione um gestor ativo.");
    const employeeId = id();
    const stamp = now();
    await run("INSERT INTO employees (id,name,email,title,department,manager_id,contract_type,hired_at,status,location,avatar,demo_role,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      employeeId,name,email,title,department,managerId,contractType,hiredAt,"Em admissão","Remoto",null,null,stamp,stamp);
    await run("INSERT INTO admissions (id,employee_id,status,start_date,progress,owner_id,created_at) VALUES (?,?,?,?,?,?,?)",
      id(),employeeId,"Documentos pendentes",hiredAt,0,user.id,stamp);
    const onboardingItems = [
      ["Confirmar dados e documentos","Admissão","rh",0],
      ["Preparar acessos e equipamentos","Acessos","rh",2],
      ["Marcar conversa de boas-vindas","Integração","gestor",3],
      ["Ler políticas da equipe","Políticas","colaborador",5],
    ];
    for (const [taskTitle, category, owner, due] of onboardingItems) {
      await run("INSERT INTO onboarding_tasks (id,employee_id,title,category,owner_role,due_at,status,completed_at,created_at) VALUES (?,?,?,?,?,?,?,?,?)",
        id(),employeeId,taskTitle,category,owner,day(Number(due)),"Pendente",null,stamp);
    }
    await recordAudit(user,"create","employee",employeeId,`Cadastrou ${name} e iniciou admissão/onboarding.`);
    return json({ ok: true, id: employeeId });
  }
  if (kind === "employee.update") {
    if (user.role !== "rh") return fail("Somente RH pode alterar o cadastro profissional.",403);
    const employeeId = validText(body.id,3,80);
    const status = ["Ativa","Em onboarding","Em admissão","Em desligamento","Inativa"].includes(String(body.status)) ? String(body.status) : null;
    if (!employeeId || !status) return fail("Status inválido.");
    const employee = await first<{name:string,status:string}>("SELECT name,status FROM employees WHERE id=?",employeeId);
    if (!employee) return fail("Colaborador não encontrado.",404);
    await run("UPDATE employees SET status=?, updated_at=? WHERE id=?",status,now(),employeeId);
    await recordAudit(user,"update","employee",employeeId,`Alterou o status de ${employee.name}: ${employee.status} → ${status}.`);
    return json({ok:true});
  }
  if (kind === "onboarding.complete") {
    const taskId = validText(body.id,3,80);
    const task = taskId ? await first<{employee_id:string;title:string;owner_role:string;status:string}>("SELECT employee_id,title,owner_role,status FROM onboarding_tasks WHERE id=?",taskId) : null;
    if (!task) return fail("Etapa não encontrada.",404);
    if (task.status === "Concluída") return fail("Esta etapa já foi concluída.",409);
    if (user.role === "colaborador" && task.employee_id !== user.id) return fail("Esta etapa não pertence ao seu perfil.",403);
    if (user.role === "gestor") {
      const employee = await first<{manager_id:string|null}>("SELECT manager_id FROM employees WHERE id=?",task.employee_id);
      if (employee?.manager_id !== user.id) return fail("Etapa fora da sua equipe.",403);
    }
    if (user.role === task.owner_role || user.role === "rh" || (user.role === "gestor" && task.owner_role === "gestor")) {
      await run("UPDATE onboarding_tasks SET status='Concluída', completed_at=? WHERE id=?",now(),taskId);
      await recordAudit(user,"complete","onboarding_task",taskId,`Concluiu a etapa “${task.title}”.`);
      return json({ok:true});
    }
    return fail("Seu perfil não pode concluir esta etapa.",403);
  }
  if (kind === "training.complete") {
    const trainingId = validText(body.id,3,80);
    const training = trainingId ? await first<{employee_id:string;title:string;status:string}>("SELECT employee_id,title,status FROM training_assignments WHERE id=?",trainingId) : null;
    if (!training) return fail("Treinamento não encontrado.",404);
    if (training.status === "Concluído") return fail("Este treinamento já foi concluído.",409);
    if (user.role === "colaborador" && training.employee_id !== user.id) return fail("Treinamento fora do seu perfil.",403);
    if (user.role === "gestor") {
      const employee = await first<{manager_id:string|null}>("SELECT manager_id FROM employees WHERE id=?",training.employee_id);
      if (employee?.manager_id !== user.id) return fail("Treinamento fora da sua equipe.",403);
    }
    await run("UPDATE training_assignments SET status='Concluído', completed_at=? WHERE id=?",now(),trainingId);
    await recordAudit(user,"complete","training",trainingId,`Concluiu “${training.title}”.`);
    return json({ok:true});
  }
  if (kind === "document.create") {
    if (user.role !== "rh") return fail("Somente RH pode registrar documentos.",403);
    const employeeId = validText(body.employeeId,3,80);
    const name = validText(body.name,3,100);
    const category = validText(body.category,2,50);
    const expiresOn = body.expiresOn ? validDate(body.expiresOn) : null;
    const restricted = body.restricted === true || body.restricted === "true" ? 1 : 0;
    if (!employeeId || !name || !category || (body.expiresOn && !expiresOn)) return fail("Revise os dados do documento.");
    const employee = await first("SELECT id FROM employees WHERE id=?",employeeId);
    if (!employee) return fail("Colaborador não encontrado.",404);
    const documentId=id();
    await run("INSERT INTO documents (id,employee_id,name,category,expires_on,status,restricted,file_label,updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
      documentId,employeeId,name,category,expiresOn,expiresOn && expiresOn < day(0) ? "Vencido" : "A revisar",restricted,"Registro interno",now());
    await recordAudit(user,"create","document",documentId,`Registrou “${name}” para revisão.`);
    return json({ok:true,id:documentId});
  }
  if (kind === "offboarding.start") {
    if (user.role !== "rh") return fail("Somente RH pode iniciar desligamentos.",403);
    const employeeId=validText(body.employeeId,3,80);
    const reason=validText(body.reason,8,220);
    const dueAt=validDate(body.dueAt);
    const employee=employeeId ? await first<{name:string;status:string}>("SELECT name,status FROM employees WHERE id=?",employeeId) : null;
    if (!employee || !reason || !dueAt) return fail("Informe a pessoa, o motivo e a data prevista.");
    if (employee.status === "Em desligamento" || employee.status === "Inativa") return fail("Este colaborador já está em desligamento ou inativo.");
    const offId=id();
    const stamp=now();
    await run("INSERT INTO offboardings (id,employee_id,status,start_date,due_at,reason_demo,created_at) VALUES (?,?,?,?,?,?,?)",
      offId,employeeId,"Em andamento",day(0),dueAt,reason,stamp);
    const tasks=[
      ["Conversa de encerramento","rh",0],
      ["Devolver equipamento corporativo","colaborador",1],
      ["Revogar acessos internos","rh",2],
      ["Registrar passagem de atividades","gestor",3],
    ];
    for (const [title,owner,offset] of tasks) {
      await run("INSERT INTO offboarding_tasks (id,offboarding_id,title,owner_role,due_at,status) VALUES (?,?,?,?,?,?)",id(),offId,title,owner,day(Number(offset)),"Pendente");
    }
    await run("UPDATE employees SET status='Em desligamento',updated_at=? WHERE id=?",stamp,employeeId);
    await recordAudit(user,"start","offboarding",offId,`Iniciou checklist de desligamento para ${employee.name}.`);
    return json({ok:true,id:offId});
  }
  if (kind === "offboarding.complete") {
    const taskId=validText(body.id,3,80);
    const task=taskId ? await first<{title:string;offboarding_id:string;owner_role:string;status:string;employee_id:string}>("SELECT t.title,t.offboarding_id,t.owner_role,t.status,o.employee_id FROM offboarding_tasks t JOIN offboardings o ON o.id=t.offboarding_id WHERE t.id=?",taskId) : null;
    if (!task) return fail("Etapa não encontrada.",404);
    if (task.status === "Concluída") return fail("Esta etapa já foi concluída.",409);
    if (user.role === "gestor") {
      const employee = await first<{manager_id:string|null}>("SELECT manager_id FROM employees WHERE id=?",task.employee_id);
      if (task.owner_role !== "gestor" || employee?.manager_id !== user.id) return fail("Esta etapa está fora da sua responsabilidade.",403);
    } else if (user.role === "colaborador") {
      if (task.owner_role !== "colaborador" || task.employee_id !== user.id) return fail("Esta etapa não pertence ao seu perfil.",403);
    } else if (user.role !== "rh") {
      return fail("Perfil sem permissão para esta etapa.",403);
    }
    await run("UPDATE offboarding_tasks SET status='Concluída',completed_at=? WHERE id=? AND status!='Concluída'",now(),taskId);
    const pending=await first<{total:number}>("SELECT COUNT(*) AS total FROM offboarding_tasks WHERE offboarding_id=? AND status!='Concluída'",task.offboarding_id);
    if ((pending?.total??0)===0) {
      await run("UPDATE offboardings SET status='Concluído',completed_at=? WHERE id=?",now(),task.offboarding_id);
      await run("UPDATE employees SET status='Inativa',updated_at=? WHERE id=(SELECT employee_id FROM offboardings WHERE id=?)",now(),task.offboarding_id);
    }
    await recordAudit(user,"complete","offboarding_task",taskId,`Concluiu a etapa “${task.title}” do desligamento.`);
    return json({ok:true});
  }
  if (kind === "announcement.create") {
    if (user.role !== "rh") return fail("Somente RH pode publicar comunicados.",403);
    const title=validText(body.title,4,90);
    const category=validText(body.category,2,40);
    const message=validText(body.body,12,500);
    const imagePath=["/images/stories/boas-vindas.webp","/images/stories/cultura-time.webp","/images/stories/aprendizado.webp","/images/stories/conquistas.webp"].includes(String(body.imagePath)) ? String(body.imagePath) : "/images/stories/conquistas.webp";
    if(!title||!category||!message) return fail("Preencha título, categoria e conteúdo.");
    const audience=["todos","gestores","colaboradores","rh"].includes(String(body.audience)) ? String(body.audience) : "todos";
    const newsId=id();
    await run("INSERT INTO announcements (id,title,category,body,image_path,audience,published_at) VALUES (?,?,?,?,?,?,?)",newsId,title,category,message,imagePath,audience,now());
    await recordAudit(user,"publish","announcement",newsId,`Publicou o comunicado “${title}”.`);
    return json({ok:true,id:newsId});
  }
  if (kind === "rule.update") {
    if (user.role !== "rh") return fail("Somente RH pode configurar alertas.",403);
    const ruleId=validText(body.id,3,80);
    const threshold=Number(body.thresholdDays);
    const enabled=body.enabled===false?0:1;
    if(!ruleId||!Number.isInteger(threshold)||threshold<0||threshold>60) return fail("O intervalo precisa ser de 0 a 60 dias.");
    const rule=await first<{name:string}>("SELECT name FROM automation_rules WHERE id=?",ruleId);
    if(!rule) return fail("Regra não encontrada.",404);
    await run("UPDATE automation_rules SET threshold_days=?,enabled=?,updated_at=? WHERE id=?",threshold,enabled,now(),ruleId);
    await recordAudit(user,"configure","automation_rule",ruleId,`Ajustou “${rule.name}” para ${threshold} dia(s).`);
    return json({ok:true});
  }
  if (kind === "attendance.correction") {
    const attendanceId=validText(body.id,3,80);
    const reason=validText(body.reason,8,240);
    const record=attendanceId?await first<{employee_id:string;work_date:string}>("SELECT employee_id,work_date FROM attendance WHERE id=?",attendanceId):null;
    if(!record||!reason) return fail("Informe o registro e o motivo da correção.");
    if(user.role==="colaborador"&&record.employee_id!==user.id) return fail("Este registro não pertence ao seu perfil.",403);
    if(user.role==="gestor"){
      const emp=await first<{manager_id:string|null}>("SELECT manager_id FROM employees WHERE id=?",record.employee_id);
      if(emp?.manager_id!==user.id)return fail("Registro fora da sua equipe.",403);
    }
    const requestId=id();
    await run("INSERT INTO requests (id,employee_id,type,title,details,start_date,end_date,status,reviewer_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
      requestId,record.employee_id,"Ajuste de ponto",`Correção de ponto · ${record.work_date}`,reason,record.work_date,null,"Pendente",user.role==="gestor"?user.id:"emp-001",now(),now());
    await recordAudit(user,"request_correction","attendance",attendanceId,`Solicitou correção do espelho de ponto de ${record.work_date}.`);
    return json({ok:true,id:requestId});
  }
  return fail("Ação não reconhecida.",404);
}
function assertSameOrigin(request: Request) {
  const origin = request.headers.get("Origin");
  return !origin || origin === new URL(request.url).origin || origin === "https://dintre.netlify.app";
}
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    if (url.pathname === "/api/session") {
      await ensureDemoSeeded();
      const user = await currentSession(request);
      // An unauthenticated visit to the login screen is a normal state, not an
      // API error; returning 200 keeps the client from showing a stale warning.
      return json({ user });
    }
    if (url.pathname === "/api/bootstrap") {
      const user = await visible(request);
      if (!user) return fail("Entre com um dos perfis disponíveis.", 401);
      return json(await getBootstrap(user));
    }
    return fail("Rota não encontrada.",404);
  } catch {
    return fail("Não foi possível carregar os dados.",500);
  }
}
export async function POST(request: Request) {
  if (!assertSameOrigin(request)) return fail("Origem inválida.",403);
  try {
    const url = new URL(request.url);
    if (url.pathname === "/api/session") {
      await ensureDemoSeeded();
      const body=await request.json() as {role?:unknown};
      const role=body.role as Role;
      if(!Object.hasOwn(demoProfiles,role)) return fail("Perfil de acesso inválido.");
      const profile=demoProfiles[role];
      const tokenBytes=crypto.getRandomValues(new Uint8Array(32));
      const token=Array.from(tokenBytes,(value)=>value.toString(16).padStart(2,"0")).join("");
      const tokenHash=await digest(token);
      const expires=Date.now()+1000*60*60*8;
      const stamp=now();
      await run("INSERT INTO sessions (id,token_hash,role,employee_id,expires_at,created_at) VALUES (?,?,?,?,?,?)",
        id(),tokenHash,role,profile.employeeId,expires,stamp);
      const employee=await first<DemoUser>("SELECT id,name,email,title,avatar FROM employees WHERE id=?",profile.employeeId);
      if(!employee) return fail("Perfil indisponível.",500);
      await run("INSERT INTO audit_logs (actor_id,actor_name,actor_role,action,entity_type,entity_id,summary,created_at) VALUES (?,?,?,?,?,?,?,?)",
        employee.id,employee.name,role,"sign_in","session",id(),`Entrou no ambiente como ${role==="rh"?"RH":role==="gestor"?"gestor":"colaborador"}.`,stamp);
      const headers=new Headers();
      const cookie = cookieName(request);
      headers.append("Set-Cookie",`${cookie}=${token}; Max-Age=28800; Path=/; HttpOnly;${cookie.startsWith("__Host-") ? " Secure;" : ""} SameSite=Strict`);
      return json({user:{...employee,role}},200,headers);
    }
    if(url.pathname==="/api/actions"){
      const user=await visible(request);
      if(!user)return fail("Sua sessão expirou. Entre novamente.",401);
      const body=await request.json() as Record<string,unknown>;
      return await action(user,body);
    }
    return fail("Rota não encontrada.",404);
  } catch (error) {
    if (error instanceof SyntaxError) return fail("O corpo enviado não é um JSON válido.");
    return fail("A ação não pôde ser concluída. Confira os dados e tente novamente.",500);
  }
}
export async function DELETE(request: Request) {
  if (!assertSameOrigin(request)) return fail("Origem inválida.",403);
  try {
    const token=readCookie(request,cookieName(request));
    if(token){
      const tokenHash=await digest(token);
      const session=await first<{id:string;role:Role;employee_id:string;name:string;title:string;avatar:string|null}>("SELECT s.id,s.role,s.employee_id,e.name,e.title,e.avatar FROM sessions s JOIN employees e ON e.id=s.employee_id WHERE s.token_hash=?",tokenHash);
      if(session){
        await run("DELETE FROM sessions WHERE token_hash=?",tokenHash);
        await recordAudit(session as Session,"sign_out","session",session.id,"Saiu do portal.");
      }
    }
    const cookie = cookieName(request);
    const secure = cookie.startsWith("__Host-") ? " Secure;" : "";
    return json({ok:true},200,{ "Set-Cookie": `${cookie}=; Max-Age=0; Path=/; HttpOnly;${secure} SameSite=Strict` });
  } catch {
    const cookie = cookieName(request);
    const secure = cookie.startsWith("__Host-") ? " Secure;" : "";
    return json({ok:true},200,{ "Set-Cookie": `${cookie}=; Max-Age=0; Path=/; HttpOnly;${secure} SameSite=Strict` });
  }
}

