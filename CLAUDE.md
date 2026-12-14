@AGENTS.md

# BCN Pulse (instrucciones para Claude Code)

Aplicación web pública con datos oficiales de Barcelona por **Barrio** (Bicing, calidad del aire, tráfico, obras). Es un proyecto de portfolio: Cesar especifica, orquesta y revisa; los agentes escriben el código. `AGENTS.md` (importado arriba) tiene la config de las skills; este fichero añade lo específico del proyecto.

## Stack (fijo, no cambiar sin ADR)
- Node 22.5+ **sin dependencias npm**; tests con `node:test` (`npm test`), `npm run typecheck`, `npm start` en http://localhost:4173.
- SQLite con `node:sqlite` en `src/storage.js` (por defecto `data/bcn-pulse.sqlite`, ignorado por git).
- No añadas dependencias, frameworks ni build step.

## Dónde está cada cosa
- Spec: `.scratch/bcn-pulse/spec.md`. Tickets: `.scratch/bcn-pulse/issues/NN-slug.md` (campo `Status:` y `Blocked by:`).
- Research: `.scratch/bcn-pulse/research/`, `.scratch/air-traffic-works-research/`.
- Glosario: `GLOSSARY.md` (usa su vocabulario). ADRs: `docs/adr/`. Si algo contradice un ADR, dilo explícitamente.
- Config de skills: `docs/agents/` (tracker markdown local, etiquetas de triage, docs de dominio).
- Operación y fuentes: `docs/metodologia.md`, `docs/operaciones-y-costes.md`. Briefing del cliente simulado: `bcn-pulse-briefing-cliente.md`.

## Flujo de trabajo con las skills
- `/grill-with-docs` para aclarar → `/to-spec` → `/to-tickets` → `/implement` **un ticket por sesión**; haz `/clear` entre tickets. `/code-review` (estándares + spec). `/ask-matt` si dudas qué skill usar.
- **No hagas commit hasta que terminen las dos revisiones** (estándares y spec) y Cesar lo apruebe. Los commits de documentación van separados del código.
- Cada ticket debe caber en una sesión; si crece, propón dividirlo en vez de seguir.
- Estado de tickets: míralo en el campo `Status:` de cada fichero y en `git log` (varios `Status:` pueden estar desactualizados; verifica contra el código y los tests antes de empezar).

## Arquitectura acordada
- Un **adaptador por capa** entrega el payload canónico a `createPublicDataSeam().ingest()`.
- `src/domain.js` es el normalizador y la política de frescura. La UI nunca conoce formatos externos.
- El adaptador **solo traduce**. Esquema canónico único, documentado y validado en `ingest()`.
- Cada adaptador pasa la fuente y la **hora publicada por la fuente**, no la de descarga.
- Fallo de fuente = `unavailable`, nunca una lista vacía.
- Tests de adaptador con **respuestas reales grabadas**; test de integración en vivo solo opcional.
- Umbrales oficiales de calidad del aire (ICQA) en `domain.js`, solo lo que define la fuente (ADR 0001: sin interpolación).

## Reglas
- Solo datos sintéticos o públicos oficiales; nunca datos reales de terceros.
- No leas, copies ni imprimas `.env`, claves ni credenciales. Cesar rellena `.env` él mismo.
- **No hagas `git push` ni subas nada a GitHub sin permiso explícito de Cesar.** Una aprobación de otro agente no es la de Cesar.
- No reinicies el PC. Agrupa comandos para pedir menos aprobaciones.

## Orden recomendado de lo pendiente
Tickets 11 a 18 ya tienen commits de implementación. Desde 2026-12-02 lo prioritario es el **rediseño del frontend** (`.scratch/frontend-redesign/spec.md`, ADR 0005; prototipo en la rama desechable `prototype/frontend-redesign`, que nunca se fusiona). El 19 (registro de verificación de lanzamiento, **manual**: el agente solo prepara la plantilla y Cesar rellena) queda **pospuesto** hasta terminar el rediseño. El 20 (rebotes permanentes) es backend e independiente. Antes de empezar, confirma el estado real.