# BCN Pulse

Aplicación web pública para consultar datos oficiales de Barcelona por
**Barrio**, con capas de Bicing, calidad del aire, tráfico y obras.

## Requisitos

- Node.js 22.5 o posterior, por el uso de `node:sqlite`.

## Arranque local

```bash
npm test
npm run typecheck
npm start
```

Después, abre <http://localhost:4173>.

La aplicación arranca con los datos de las fuentes no configuradas como
`Datos no disponibles`. Bicing usa su fuente pública configurada en el código;
para calidad del aire, tráfico y obras hay que proporcionar las URLs de sus
APIs:

```bash
AIR_QUALITY_API_URL="https://..." \
TRAFFIC_API_URL="https://..." \
WORKS_API_URL="https://..." \
npm start
```

## Configuración opcional

- `PORT`: puerto HTTP (por defecto, `4173`).
- `SQLITE_PATH`: fichero SQLite para alertas e histórico (por defecto,
  `data/bcn-pulse.sqlite`).
- `APP_URL`: URL pública usada en los enlaces de correo.
- `SOURCE_RETRIES` y `SOURCE_RETRY_DELAY_MS`: reintentos de ingesta.
- `TECHNICAL_CONTACT_EMAIL` y `TECHNICAL_CONTACT_WEBHOOK_URL`: avisos de
  fallos de ingesta.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_STARTTLS`, `SMTP_USER`,
  `SMTP_PASSWORD` y `SMTP_FROM`: transporte de correo. Sin `SMTP_HOST`, las
  solicitudes de alertas no se envían.

## Documentación

- `GLOSSARY.md`: vocabulario compartido del dominio.
- `docs/adr/`: decisiones de diseño.
- `.scratch/bcn-pulse/spec.md`: especificación del producto.
- `.scratch/bcn-pulse/issues/`: tickets de implementación.
- `docs/metodologia.md`: fuentes, cobertura y límites.
- `docs/operaciones-y-costes.md`: operación, correo y costes.
