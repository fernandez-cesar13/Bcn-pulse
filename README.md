# BCN Pulse

[English](README.en.md)

BCN Pulse es una web que reúne en un mapa datos oficiales de Barcelona sobre Bicing, calidad del aire, tráfico y obras, barrio a barrio. Está pensada para vecinos y entidades que quieren saber qué pasa en su barrio con datos que puedan citar, sin valores inventados ni interpolados.

Es un proyecto de portfolio: el cliente y el [briefing](bcn-pulse-briefing-cliente.md) son ficticios; los datos son reales.

<!-- Capturas pendientes: ver docs/img/README.md
![Mapa de Barcelona con la capa Bicing](docs/img/mapa.png)
![Resumen de un barrio](docs/img/barrio.png)
![Histórico de una estación](docs/img/historico.png)
![BCN Pulse en el móvil](docs/img/movil.png)
![Recorrido por la aplicación](docs/img/demo.gif)
-->

## Qué hace

- **Bicing:** bicis mecánicas, bicis eléctricas y anclajes libres por estación, desde el GBFS oficial. Funciona sin configurar nada.
- **Calidad del aire:** estaciones de medición, desde Open Data BCN, con su categoría según la tabla ICQA de la Generalitat. Tampoco hay que configurar nada.
- **Tráfico:** estado de los tramos principales, desde Open Data BCN: fluido, denso, congestionado o cortado. Funciona sin configurar nada.
- **Obras:** ubicación, fechas y afectación, indicando qué campos no publica la fuente.
- **Resumen e histórico** de cada uno de los 73 barrios, con los huecos a la vista.
- **Alertas por correo** de aire malo u obra nueva, con verificación, un aviso diario como máximo y baja con un clic.
- **Exportación** de los datos en CSV y del gráfico como imagen.
- **Catalán y castellano**, también en los gráficos exportados.

La capa de obras necesita hoy que indiques la URL de su fuente. Sin ella aparece como no disponible.

## Arranque en local

Necesitas Node.js 22.13 o posterior. No hay dependencias que instalar ni paso de compilación.

```bash
npm start
```

Abre <http://localhost:4173>.

Para configurar fuentes o correo, copia `.env.example` como `.env`, rellena lo que necesites y arranca así:

```bash
node --env-file=.env server.js
```

### Tests

```bash
npm test
npm run typecheck
```

`npm test` usa `node:test` y no llama a ninguna fuente externa. `npm run typecheck` solo comprueba la sintaxis.

## Arquitectura

```
fuente oficial → normalizador de la capa → servidor HTTP → mapa SVG en el navegador
                                               ↓
                              SQLite (histórico, alertas, obras vistas)
```

- **Un adaptador por capa.** Cada fuente se traduce a un formato común con su procedencia y su hora publicada. La interfaz no conoce los formatos externos. Bicing, aire y tráfico ya tienen su fuente integrada; la de obras está pendiente.
- **Dominio** (`src/domain.js`): normaliza los datos y decide cuándo están desactualizados. La clasificación del aire está en `src/air-quality.js`.
- **Servidor** (`server.js`): HTTP de Node, sin framework. Si una fuente falla, sirve el último dato válido y lo marca como desactualizado.
- **Base de datos** (`src/storage.js`): SQLite con `node:sqlite`, en `data/`, fuera de git.
- **Interfaz** (`public/`): HTML, CSS y JavaScript sin dependencias npm, con un mapa SVG propio.

Las decisiones están en [`docs/adr/`](docs/adr/), el vocabulario en [`GLOSSARY.md`](GLOSSARY.md) y el tratamiento de los datos en [`docs/metodologia.md`](docs/metodologia.md).

## Datos y licencias

Licencias consultadas el 14-12-2026 en las fichas oficiales.

| Datos | Fuente | Licencia |
|---|---|---|
| Bicing | [GBFS de Bicing](https://barcelona.publicbikesystem.net/customer/gbfs/v2/gbfs.json) | El feed no declara ninguna. Los [mismos datos en Open Data BCN](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/estat-estacions-bicing) son CC BY 4.0, pero allí exigen token |
| Calidad del aire | Open Data BCN: [lecturas](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/qualitat-aire-detall-bcn) y [estaciones](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/qualitat-aire-estacions-bcn) | CC BY 4.0 |
| Tráfico | Open Data BCN: [estado de los tramos](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams) y [relación de tramos](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/transit-relacio-trams) | CC BY 4.0 |
| Obras | [Open Data BCN, obras](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/obres) | CC BY 4.0 |
| Límites de los barrios | [Open Data BCN, unidades administrativas](https://opendata-ajuntament.barcelona.cat/data/ca/dataset/20170706-districtes-barris) | CC BY 4.0 |

Fuente: Ajuntament de Barcelona. La tabla de categorías del aire es de la Generalitat de Catalunya. Ninguna de las dos participa en este proyecto ni lo avala.

## Cómo se ha hecho

Yo especifico, orquesto y reviso; los agentes escriben el código. Empecé con OpenCode y ahora uso Claude Code.

1. El briefing se convierte en una [especificación](.scratch/bcn-pulse/spec.md) y en decisiones de diseño (ADR).
2. La especificación se divide en [tickets](.scratch/bcn-pulse/issues/) con criterios de aceptación, cada uno abarcable en una sesión.
3. El agente implementa con tests, y cada cambio se revisa contra los estándares del proyecto y contra la especificación.
4. Yo apruebo el resultado. Las reglas que siguen los agentes están en [`CLAUDE.md`](CLAUDE.md) y [`AGENTS.md`](AGENTS.md).

## Limitaciones conocidas

- Obras no tiene aún una fuente por defecto. La de la tabla necesita además un adaptador propio: poner su URL no basta.
- Los tramos de tráfico sin dato no se dibujan. El 14-12-2026 eran 191 de 532, y otros 5 no tenían geometría publicada.
- Los datos del aire llegan con algo más de una hora de retraso, el de su fuente.
- El servidor consulta las fuentes cuando alguien visita la web. Sin visitas no se guarda histórico ni se envían alertas.
- Los rebotes permanentes de correo todavía no se detectan solos.
- PM10, PM2,5 y O₃ horarios no se clasifican, porque la tabla ICQA exige medias de varias horas.
- Faltan las comprobaciones manuales de lanzamiento: navegadores, rendimiento en 4G y contraste con las fuentes oficiales.

## Licencia

El código se publica con licencia [MIT](LICENSE), a nombre de César Fernández. Los datos conservan la licencia de su fuente.
