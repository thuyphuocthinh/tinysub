# Testing Hygiene Checklist

> Distilled from `clean-code-typescript` (F.I.R.S.T.), `nestjs-testing` (`GUARD-NEST-01`), and modern Jest/Vitest/RTL practices.

---

## 1. Behavior Over Implementation & Ban Pass-Through Echoes (HIGH)

Assert observable outcomes (return value, HTTP status + body, DOM state, persisted DB row) — not internal helper calls or 1:1 mocked echoes.

- **❌ Incorrect (`GUARD-NEST-01` pass-through echo):**
```ts
jest.spyOn(service, 'create').mockResolvedValue({ id: '1' });
expect(await controller.create(dto)).toEqual({ id: '1' }); // Tests nothing real (pipes/guards/status)!
```

- **✅ Correct:**
```ts
// Verify actual HTTP layer (ValidationPipe, Guards, Status, Response DTO) or service business invariants
const res = await request(app.getHttpServer())
  .post('/orders')
  .set('Authorization', `Bearer ${userToken}`)
  .send({ items: [] }) // invalid payload
  .expect(400);
expect(res.body.message).toContain('items');
```

---

## 2. Typed Fixtures — Never Mock with `as any` (HIGH)

Never silence type mismatches in mocks with `as any`; build typed factory helpers matching the real interface.

- **❌ Incorrect:**
```ts
const repo = { findOne: jest.fn().mockResolvedValue({ id: 1 }) } as any;
```

- **✅ Correct:**
```ts
function createMockUserRepo(): jest.Mocked<Pick<UserRepository, 'findById' | 'save'>> {
  return {
    findById: jest.fn(),
    save: jest.fn(),
  };
}
```

---

## 3. F.I.R.S.T. Isolation & Mandatory Cleanup (CRITICAL)

- **Fast, Independent, Repeatable, Self-validating, Timely**.
- Always restore fake timers (`jest.useRealTimers()` / `vi.useRealTimers()`), spies (`restoreAllMocks()`), and temp directories (`fs.rmSync(..., { recursive: true, force: true })`) inside `afterEach`.
- Never rely on execution order or shared mutable state between `test()` blocks.

- **❌ Incorrect:**
```ts
test('expires token', () => {
  jest.useFakeTimers();
  // forgot to restore real timers -> breaks subsequent tests!
});
```

- **✅ Correct:**
```ts
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});
```

---

## 4. Strong Assertions & Edge/Error Paths (MEDIUM)

- Prefer exact contract assertions (`toEqual`, `toMatchObject`, specific error message/status) over weak checks (`toBeDefined()`, `toBeTruthy()`).
- Always cover: happy path, boundary values (`0`, `""`, max length), and failure paths (`400`, `401`, `403`, `404`, network/DB rejection).
- Map every `AC-n` in `targets/*.md` to at least one automated test.

---

## 5. AI Agent & Data Eval Standards (5 Pillars · 4 Rules · Eval Pyramid)

For Agentic / LLM / ETL / RAG features (`docs/core-principles-and-coding-standards/eval-standards.md`):
- **5 Measurements**: (1) Code-graded Ground-Truth correctness (`SUM`, counts, leading-zero preservation, schemas — never trust fluent prose over math), (2) Reliability (`pass@k` potential vs `pass^k` production repeatability), (3) Trajectory/routing quality, (4) Latency (`p50/p95/p99`), cost & RAM/disk ceiling, (5) Safety, boundary & no-hallucination failure handling.
- **4 Design Rules & Pyramid**: Run cheap deterministic checks (`arch`, `typecheck`, `test`, `eval:unit`, `eval:rust`, `eval:profiler`) before expensive LLM/live gates (`eval:skill`, `eval:load`, `eval:live`); separate *Dev vs Held-out* prompts/datasets; keep *Regression* sets near `100%` separately from *Capability* targets; feed every production bug permanently into the regression flywheel.
