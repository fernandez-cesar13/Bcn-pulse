import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildChartImage, renderHistoryChart } from "../src/domain.js";

const barrio = { id: "b-1", name: "Barrio Centro" };

function bicingHistory() {
  return {
    barrio,
    layer: "bicing",
    status: "available",
    hasHistory: true,
    series: [
      {
        identity: "s-1",
        label: "Estación 1",
        points: [
          {
            publishedAt: "2026-01-02T10:00:00Z",
            observedAt: "2026-01-02T10:00:00Z",
            value: { mechanicalBikes: 2, electricBikes: null, docksAvailable: null },
            origin: "published",
            limitations: ["contacto private@example.com"],
            email: "private@example.com",
            subscription: "secret"
          },
          {
            publishedAt: "2026-01-02T10:30:00Z",
            observedAt: "2026-01-02T10:30:00Z",
            value: { mechanicalBikes: 8, electricBikes: null, docksAvailable: null },
            origin: "published",
            limitations: []
          }
        ]
      },
      {
        identity: "s-2",
        label: "Estación ajena",
        points: [
          {
            publishedAt: "2026-01-02T10:15:00Z",
            value: { mechanicalBikes: 99, electricBikes: 1, docksAvailable: 1 },
            origin: "published",
            limitations: []
          }
        ]
      }
    ],
    gaps: [],
    provenance: {
      source: "fuente oficial de bicing",
      publishedAt: "2026-01-02T10:30:00Z",
      limitations: ["contacto private@example.com"]
    }
  };
}

test("la imagen del gráfico filtrado dibuja la serie visible con título, unidades y procedencia, sin datos personales", () => {
  const history = bicingHistory();
  const image = buildChartImage({
    barrio,
    layer: "bicing",
    history,
    element: "s-1",
    elementLabel: "Estación 1",
    from: "2026-01-02",
    to: "2026-01-02"
  });

  assert.match(image, /<svg[^>]*viewBox="0 0 900 /);
  assert.match(image, /Barrio Centro/);
  assert.match(image, /Capa: Bicing/);
  assert.match(image, /Elemento: Estación 1/);
  assert.match(image, /Periodo: 2026-01-02 — 2026-01-02/);
  assert.match(image, /Unidades: bicicletas y anclajes \(unidades\)/);
  assert.match(image, /Procedencia: fuente oficial de bicing/);
  assert.match(image, /Hora publicada: 2026-01-02T10:30:00Z/);
  assert.match(image, /contacto \[dato personal omitido\]/);
  assert.match(image, /polyline[^>]*points="18,122 502,18"/);
  assert.match(renderHistoryChart(historyForElement(history, "s-1")), /points="18,122 502,18"/);
  assert.doesNotMatch(image, /Estación ajena|99|private@example\.com|secret|subscription|email/i);
});

test("la imagen respeta el periodo y no dibuja observaciones fuera de él", () => {
  const history = bicingHistory();
  history.series[0].points.push({
    publishedAt: "2026-01-04T10:00:00Z",
    observedAt: "2026-01-04T10:00:00Z",
    value: { mechanicalBikes: 77, electricBikes: null, docksAvailable: null },
    origin: "published",
    limitations: []
  });
  const image = buildChartImage({
    barrio,
    layer: "bicing",
    history,
    element: "s-1",
    from: "2026-01-02",
    to: "2026-01-02"
  });

  assert.match(image, /polyline[^>]*points="18,122 502,18"/);
  assert.doesNotMatch(image, /2026-01-04T10:00:00Z/);
  assert.doesNotMatch(image, /77/);
});

test("la imagen conserva el hueco y no interpola la serie", () => {
  const history = bicingHistory();
  history.series[0].points.push({
    publishedAt: "2026-01-02T12:30:00Z",
    observedAt: "2026-01-02T12:30:00Z",
    value: { mechanicalBikes: 5, electricBikes: null, docksAvailable: null },
    origin: "published",
    limitations: []
  });
  const image = buildChartImage({ barrio, layer: "bicing", history, element: "s-1" });

  assert.match(image, /polyline[^>]*points="18,122 115,18"/);
  assert.match(image, /<circle cx="502" cy="70"/);
  assert.doesNotMatch(image, /polyline[^>]*points="[^"]*115,18 502,70"/);
  assert.match(image, /1 hueco\(s\) de datos conservado\(s\); no se han interpolado/);
});

test("la imagen de tráfico usa los carriles del gráfico categórico y el Tramo seleccionado", () => {
  const history = {
    barrio,
    layer: "traffic",
    status: "available",
    hasHistory: true,
    series: [
      {
        identity: "t-1",
        label: "Tramo 1",
        points: [
          { publishedAt: "2026-01-02T10:00:00Z", value: "fluido", origin: "published", limitations: [] },
          { publishedAt: "2026-01-02T10:30:00Z", value: "denso", origin: "published", limitations: [] }
        ]
      },
      {
        identity: "t-2",
        label: "Tramo ajeno",
        points: [
          { publishedAt: "2026-01-02T15:00:00Z", value: "cortado", origin: "published", limitations: [] }
        ]
      }
    ],
    gaps: [],
    provenance: { source: "fuente oficial de tráfico", publishedAt: "2026-01-02T10:30:00Z", limitations: [] }
  };
  const image = buildChartImage({
    barrio,
    layer: "traffic",
    history,
    element: "t-1",
    elementLabel: "Tramo 1"
  });

  assert.match(image, /Capa: Tráfico/);
  assert.match(image, /Unidades: estado categórico/);
  assert.match(image, /Procedencia: fuente oficial de tráfico/);
  assert.match(image, /polyline[^>]*points="92,18 502,49"/);
  assert.match(renderHistoryChart({ ...history, series: [history.series[0]] }), /points="118,18 312,49"/);
  assert.doesNotMatch(image, /Tramo ajeno|2026-01-02T15:00:00Z/);
});

test("la imagen de obras es la línea temporal del elemento filtrado y no interpola los cambios", () => {
  const history = {
    barrio,
    layer: "works",
    status: "available",
    hasHistory: true,
    series: [
      {
        identity: "obra-1",
        label: "Calle Mayor",
        points: [
          { publishedAt: "2026-01-02T10:00:00Z", value: "inicio publicado", origin: "published", limitations: [] },
          { publishedAt: "2026-01-02T12:00:00Z", value: "cambio publicado", origin: "published", limitations: ["aviso private@example.com"] }
        ]
      },
      {
        identity: "obra-2",
        label: "Obra ajena",
        points: [
          { publishedAt: "2026-01-02T11:00:00Z", value: "otra obra", origin: "published", limitations: [] }
        ]
      }
    ],
    gaps: [],
    provenance: { source: "fuente oficial de obras", publishedAt: "2026-01-02T12:00:00Z", limitations: [] }
  };
  const image = buildChartImage({
    barrio,
    layer: "works",
    history,
    element: "obra-1",
    elementLabel: "Calle Mayor"
  });

  assert.match(image, /Capa: Obras/);
  assert.match(image, /Unidades: cambios publicados/);
  assert.match(image, /Procedencia: fuente oficial de obras/);
  assert.match(image, /inicio publicado/);
  assert.match(image, /cambio publicado/);
  assert.match(image, /<circle cx="24" cy="36"/);
  assert.match(image, /<circle cx="496" cy="36"/);
  assert.match(image, /aviso \[dato personal omitido\]/);
  assert.doesNotMatch(image, /<polyline/);
  assert.doesNotMatch(image, /Obra ajena|otra obra|private@example\.com/);
});

test("la imagen no incluye el gráfico de otro Barrio", () => {
  const image = buildChartImage({
    barrio: { id: "b-2", name: "Barrio Norte" },
    layer: "bicing",
    history: bicingHistory()
  });

  assert.match(image, /Barrio Norte/);
  assert.match(image, /Este Barrio no tiene histórico disponible para esta Capa/);
  assert.match(image, /Procedencia: no publicada/);
  assert.match(image, /Hora publicada: no disponible/);
  assert.doesNotMatch(image, /Estación 1|Estación ajena|fuente oficial de bicing|<polyline/);
});

test("la imagen no presenta la hora de captura como hora publicada", () => {
  const image = buildChartImage({
    barrio,
    layer: "traffic",
    element: "t-1",
    history: {
      barrio,
      layer: "traffic",
      hasHistory: true,
      series: [{
        identity: "t-1",
        label: "Tramo 1",
        points: [{
          publishedAt: null,
          observedAt: null,
          capturedAt: "2026-01-02T10:01:00Z",
          value: "fluido",
          origin: "captured",
          limitations: []
        }]
      }],
      gaps: [],
      provenance: { source: "fuente oficial de tráfico", publishedAt: null, limitations: [] }
    }
  });

  assert.match(image, /Hora publicada: no disponible/);
  assert.match(image, /sin hora publicada/);
  assert.doesNotMatch(image, /2026-01-02T10:01:00Z/);
  assert.doesNotMatch(image, /<polyline|<circle/);
});

test("la imagen de aire categórico no inventa una escala y declara la unidad ICQA", () => {
  const image = buildChartImage({
    barrio,
    layer: "air",
    element: "est-1",
    elementLabel: "Estación Poblenou",
    history: {
      barrio,
      layer: "air",
      hasHistory: true,
      series: [{
        identity: "est-1",
        label: "Estación Poblenou",
        points: [{ publishedAt: "2026-01-02T10:00:00Z", value: "regular", origin: "published", limitations: [] }]
      }],
      gaps: [],
      provenance: { source: "fuente oficial de aire", publishedAt: "2026-01-02T10:00:00Z", limitations: [] }
    }
  });

  assert.match(image, /Unidades: categoría ICQA/);
  assert.match(image, /Estación Poblenou: Regular · Hora publicada: 2026-01-02T10:00:00Z/);
  assert.match(image, /no una escala numérica/);
  assert.doesNotMatch(image, /<polyline/);
  assert.doesNotMatch(image, /índice \(puntos\)/);
});

test("la imagen de todos los elementos nombra cada serie del Barrio", () => {
  const image = buildChartImage({ barrio, layer: "bicing", history: bicingHistory() });

  assert.match(image, /Elemento: Todos/);
  assert.match(image, /Estación 1/);
  assert.match(image, /Estación ajena/);
});

test("la imagen avisa cuando el elemento seleccionado no tiene observaciones", () => {
  const image = buildChartImage({
    barrio,
    layer: "bicing",
    history: bicingHistory(),
    element: "s-ausente",
    elementLabel: "Estación ausente",
    from: "2026-01-02",
    to: "2026-01-02"
  });

  assert.match(image, /Elemento: Estación ausente/);
  assert.match(image, /Este elemento no tiene observaciones en el periodo seleccionado/);
  assert.doesNotMatch(image, /Estación 1|Estación ajena|<polyline/);
});

test("la imagen conserva la hora publicada de la fuente", () => {
  const history = bicingHistory();
  history.provenance.publishedAt = "2026-01-02T08:00:00Z";
  const image = buildChartImage({ barrio, layer: "bicing", history, element: "s-1" });

  assert.match(image, /Hora publicada: 2026-01-02T08:00:00Z/);
  assert.doesNotMatch(image, /Hora publicada: 2026-01-02T10:30:00Z/);
});

test("el periodo seleccionado usa el día de Europe/Madrid", () => {
  const history = bicingHistory();
  history.series[0].points = [
    { publishedAt: "2026-01-01T23:30:00Z", value: { mechanicalBikes: 4, electricBikes: null, docksAvailable: null }, origin: "published", limitations: [] },
    { publishedAt: "2026-01-02T22:30:00Z", value: { mechanicalBikes: 6, electricBikes: null, docksAvailable: null }, origin: "published", limitations: [] },
    { publishedAt: "2026-01-02T23:30:00Z", value: { mechanicalBikes: 77, electricBikes: null, docksAvailable: null }, origin: "published", limitations: [] }
  ];
  const image = buildChartImage({
    barrio,
    layer: "bicing",
    history,
    element: "s-1",
    from: "2026-01-02",
    to: "2026-01-02"
  });

  assert.match(image, /<circle cx="18" cy="122"/);
  assert.match(image, /<circle cx="502" cy="18"/);
  assert.doesNotMatch(image, /polyline[^>]*points="18,122 502,18"/);
  assert.doesNotMatch(image, /77/);
});

test("un periodo no oculta una observación sin hora publicada", () => {
  const history = bicingHistory();
  history.series[0].points.push({
    publishedAt: null,
    capturedAt: "2026-01-02T11:00:00Z",
    value: { mechanicalBikes: 3, electricBikes: null, docksAvailable: null },
    origin: "captured",
    limitations: []
  });
  const image = buildChartImage({
    barrio,
    layer: "bicing",
    history,
    element: "s-1",
    from: "2026-01-02",
    to: "2026-01-02"
  });

  assert.match(image, /sin hora publicada/);
  assert.doesNotMatch(image, /2026-01-02T11:00:00Z/);
});

test("la imagen de Bicing nombra cada métrica y su valor, no solo el color", () => {
  const image = buildChartImage({ barrio, layer: "bicing", history: bicingHistory(), element: "s-1" });

  assert.match(image, /Bicicletas mecánicas/);
  assert.match(image, /Bicicletas eléctricas/);
  assert.match(image, /Anclajes disponibles/);
  assert.match(image, /mec\. 2/);
  assert.match(image, /mec\. 8/);
});

test("la imagen de aire numérico conserva la unidad visible y la del índice", () => {
  const image = buildChartImage({
    barrio,
    layer: "air",
    element: "est-1",
    history: {
      barrio,
      layer: "air",
      hasHistory: true,
      series: [{
        identity: "est-1",
        label: "Estación",
        points: [
          { publishedAt: "2026-01-02T10:00:00Z", value: 20, origin: "published", limitations: [] },
          { publishedAt: "2026-01-02T10:30:00Z", value: 80, origin: "published", limitations: [] }
        ]
      }],
      gaps: [],
      provenance: { source: "fuente aire", publishedAt: "2026-01-02T10:00:00Z", limitations: [] }
    }
  });

  assert.match(image, /Unidades: categoría ICQA · índice \(puntos\)/);
  assert.match(image, /polyline[^>]*points="18,122 502,18"/);
});

test("la descarga de la imagen es pública y el gráfico visible usa la misma forma", () => {
  const page = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const styles = readFileSync(new URL("../public/styles.css", import.meta.url), "utf8");
  const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  const exportPanel = page.slice(page.indexOf('id="tabpanel-export"'), page.indexOf('id="tabpanel-alerts"'));

  assert.match(page, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
  assert.match(exportPanel, /id="export-image"[^>]*type="button"/);
  assert.match(exportPanel, /id="export-preview"/);
  assert.doesNotMatch(exportPanel, /password|registro|authorization/i);
  assert.match(styles, /\.export-actions\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(app, /buildChartImage\(/);
  assert.match(app, /renderHistoryChart\(/);
  assert.doesNotMatch(app, /authorization|Bearer /);
});

test("en catalán, la imagen y el gráfico del histórico están en catalán", () => {
  const image = buildChartImage({ barrio, layer: "bicing", history: bicingHistory(), element: "s-1", elementLabel: "Estación 1", language: "ca" });

  assert.match(image, /aria-label="Gràfic filtrat"/);
  assert.match(image, /Capa: Bicing/);
  assert.match(image, /Element: Estación 1/);
  assert.match(image, /Període: inici — fi/);
  assert.match(image, /Unitats: bicicletes i ancoratges \(unitats\)/);
  assert.match(image, /Procedència: fuente oficial de bicing · Hora publicada: 2026-01-02T10:30:00Z/);
  assert.match(image, /Llegenda: Bicicletes mecàniques · Bicicletes elèctriques · Ancoratges disponibles/);
  assert.match(image, /Estación 1: mec\. 2 · elèct\. — · ancor\. — · 2026-01-02T10:00:00Z/);
  assert.doesNotMatch(image, /Unidades|Procedencia|Elemento:|Periodo/);

  assert.match(renderHistoryChart(historyForElement(bicingHistory(), "s-1"), "ca"), /aria-label="Sèrie històrica"/);
  const traffic = renderHistoryChart({ layer: "traffic", series: [{ identity: "t-1", label: "Tramo 1", points: [{ publishedAt: "2026-01-02T10:00:00Z", value: "fluido" }] }] }, "ca");
  assert.match(traffic, /aria-label="Històric categòric per Tram"/);
  assert.match(traffic, />Fluid</);
  assert.match(renderHistoryChart({ layer: "air", series: [{ identity: "a-1", label: "Estació", points: [{ publishedAt: "2026-01-02T10:00:00Z", value: "bona" }] }] }, "ca"),
    /La font publica estats categòrics, no una escala numèrica\./);

  const works = buildChartImage({
    barrio,
    layer: "works",
    language: "ca",
    history: {
      barrio,
      layer: "works",
      hasHistory: true,
      series: [{ identity: "obra-1", label: "Carrer Major", points: [{ publishedAt: "2026-01-02T10:00:00Z", value: null, origin: "published", limitations: ["sense geometria"] }] }],
      gaps: [],
      provenance: { source: "font oficial d'obres", publishedAt: "2026-01-02T10:00:00Z", limitations: [] }
    }
  });
  assert.match(works, /aria-label="Línia temporal d'obres"/);
  assert.match(works, /Carrer Major · Hora publicada: 2026-01-02T10:00:00Z · canvi publicat/);
  assert.match(works, /Unitats: canvis publicats/);
  assert.match(works, /Limitacions: sense geometria/);
  assert.match(works, /Element: Tots/);
});

function historyForElement(history, element) {
  return {
    ...history,
    series: history.series.filter((series) => series.identity === element),
    hasHistory: true
  };
}

test("las series de la imagen se distinguen del fondo con un contraste de al menos 3:1", () => {
  const luminance = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4))
    .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const at = "2026-01-02T10:00:00Z";
  const image = (layer, value) => buildChartImage({ barrio, layer, history: { barrio, layer, hasHistory: true, gaps: [], series: [{ identity: "x", label: "X", points: [{ publishedAt: at, value }] }], provenance: {} } });
  const images = [image("bicing", { mechanicalBikes: 1, electricBikes: 2, docksAvailable: 3 }), image("air", 42), image("traffic", "denso"), image("works", "Fase 1")];
  for (const svg of images) {
    const background = luminance(svg.match(/<rect[^>]*fill="(#[0-9a-f]{6})"/)[1]);
    const marks = [...svg.matchAll(/<circle[^>]*fill="(#[0-9a-f]{6})"/g)].map(([, color]) => color);
    assert.ok(marks.length > 0);
    assert.deepEqual(marks.filter((color) => (background + 0.05) / (luminance(color) + 0.05) < 3), []);
  }
});

// Anchura de "Congestionado" en Arial, en em: el estado más largo en los dos idiomas.
const LONGEST_STATE_EM = 6.73;

function trafficHistory() {
  return {
    barrio,
    layer: "traffic",
    hasHistory: true,
    series: [{ identity: "t-1", label: "Tramo 1", points: [
      { publishedAt: "2026-01-02T10:00:00Z", value: "fluido", limitations: [] },
      { publishedAt: "2026-01-02T10:30:00Z", value: "denso", limitations: [] }
    ] }],
    gaps: [],
    provenance: { source: "fuente oficial de tráfico", publishedAt: "2026-01-02T10:30:00Z", limitations: [] }
  };
}

function stateLabels(svg) {
  return [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)" font-size="([\d.]+)">(?:Fluido|Fluid|Denso|Dens|Congestionado|Congestionat|Cortado|Tallat)</g)]
    .map(([, x, y, size]) => ({ x: Number(x), y: Number(y), size: Number(size) }));
}

for (const language of ["es", "ca"]) {
  test(`los estados del gráfico de tráfico del histórico se leen en el panel y en el móvil (${language})`, () => {
    const svg = renderHistoryChart(trafficHistory(), language);
    const [, width, height] = svg.match(/viewBox="0 0 (\d+) (\d+)"/).map(Number);
    const labels = stateLabels(svg);
    const laneStart = Number(svg.match(/<line x1="(\d+)"/)[1]);

    assert.equal(labels.length, 4);
    // Ancho del gráfico, a la baja: 320 px en escritorio, 290 px con una pantalla de 390 y 243 px con una de 320; alto, 148 px.
    for (const available of [320, 290, 243]) {
      const scale = Math.min(available / width, 148 / height);
      for (const label of labels) assert.ok(label.size * scale >= 12, `${label.size * scale} px con ${available} px de ancho`);
    }
    for (const label of labels) assert.ok(label.x + label.size * LONGEST_STATE_EM < laneStart);
    labels.slice(1).forEach((label, index) => assert.ok(label.y - labels[index].y >= label.size * 1.2));
  });
}

// Un texto de la imagen con su posición absoluta, su tamaño de letra y el ancho que le queda hasta el borde.
function imageTexts(image) {
  const [, width, height] = image.match(/^<svg[^>]* width="(\d+)" height="(\d+)"/).map(Number);
  const chartAt = image.indexOf('<g transform="translate(');
  const [left, top] = image.slice(chartAt).match(/translate\((\d+), (\d+)\)/).slice(1).map(Number);
  return [...image.matchAll(/<text x="(\d+)" y="(\d+)"(?: font-size="(\d+)")?>([^<]*)</g)].map((match) => {
    const inChart = match.index > chartAt;
    const x = Number(match[1]) + (inChart ? left : 0);
    const y = Number(match[2]) + (inChart ? top : 0);
    return { text: match[4], size: Number(match[3] ?? 14), x, y, room: width - x, inside: y < height };
  });
}

const layerValues = { bicing: { mechanicalBikes: 2, electricBikes: 1, docksAvailable: 4 }, air: "regular", traffic: "congestionado", works: "Fase 1" };

function longHistory(layer, text) {
  return {
    barrio, layer, hasHistory: true, gaps: [],
    series: [{ identity: "x", label: text, points: [
      { publishedAt: "2026-01-02T10:00:00Z", value: layerValues[layer], limitations: [text] },
      { publishedAt: "2026-01-02T10:30:00Z", value: layerValues[layer], limitations: [] }
    ] }],
    provenance: { source: "https://opendata-ajuntament.barcelona.cat/data/ca/dataset/trams", publishedAt: "2026-01-02T10:30:00Z", limitations: [] }
  };
}

for (const layer of ["bicing", "air", "traffic", "works"]) {
  for (const language of ["es", "ca"]) {
    test(`ningún texto de la imagen baja de 12 px, se corta ni se solapa (${layer}, ${language})`, () => {
      const words = Array.from({ length: 60 }, (_, index) => `palabra${index}`);
      const image = buildChartImage({ barrio, layer, history: longHistory(layer, words.join(" ")), language });
      const texts = imageTexts(image);

      assert.deepEqual(texts.filter(({ size }) => size < 12), []);
      assert.deepEqual(texts.filter(({ inside }) => !inside), []);
      // Arial en minúsculas no baja de 0,5 em de media: con más letras, la línea se saldría de la imagen.
      assert.deepEqual(texts.filter(({ text, size, room }) => text.length * size * 0.5 > room), []);
      const ys = texts.map(({ y }) => y);
      ys.slice(1).forEach((y, index) => assert.ok(y - ys[index] >= texts[index + 1].size * 1.2, `${ys[index]} → ${y}`));
      // Partir la línea no pierde nada: la limitación sigue entera y en orden.
      assert.ok(texts.map(({ text }) => text).join(" ").includes(words.join(" ")));
    });
  }
}

test("una palabra más ancha que la imagen se parte en vez de salirse", () => {
  // La W de Arial mide 0,944 em, la letra latina más ancha.
  const wide = "W".repeat(200);
  for (const layer of ["air", "works"]) {
    const texts = imageTexts(buildChartImage({ barrio, layer, history: longHistory(layer, wide) }));
    assert.deepEqual(texts.filter(({ text, size, room }) => /^W+$/.test(text) && text.length * size * 0.944 > room), []);
    assert.ok(texts.map(({ text }) => text).join("").includes(wide));
  }
});

test("los estados del tráfico no pisan los carriles de la imagen", () => {
  const image = buildChartImage({ barrio, layer: "traffic", history: trafficHistory() });
  const labels = stateLabels(image);
  const laneStart = Number(image.match(/<line x1="(\d+)"/)[1]);
  assert.equal(labels.length, 4);
  for (const label of labels) assert.ok(label.x + label.size * LONGEST_STATE_EM < laneStart);
});

test("el gráfico de la imagen declara su tamaño, se ve entero y queda debajo de los textos", () => {
  for (const layer of ["bicing", "traffic", "works"]) {
    const image = buildChartImage({ barrio, layer, history: longHistory(layer, "Elemento") });
    const [, width, height] = image.match(/^<svg[^>]* width="(\d+)" height="(\d+)"/).map(Number);
    const [, left, top, chartWidth, chartHeight, boxWidth, boxHeight] = image
      .match(/translate\((\d+), (\d+)\)"[^>]*><svg width="(\d+)" height="(\d+)" viewBox="0 0 (\d+) (\d+)"/).map(Number);
    assert.deepEqual([chartWidth, chartHeight], [boxWidth, boxHeight]);
    assert.ok(left + chartWidth <= width && top + chartHeight <= height);
    const header = image.slice(0, image.indexOf('<g transform="translate('));
    assert.ok(Math.max(...[...header.matchAll(/<text x="\d+" y="(\d+)"/g)].map((match) => Number(match[1]))) < top);
  }
});

test("un correo largo se oculta entero aunque la línea se parta", () => {
  const email = `${"a".repeat(150)}@example.com`;
  for (const layer of ["air", "works"]) {
    const image = buildChartImage({ barrio, layer, history: longHistory(layer, `aviso ${email} fin`) });
    assert.match(image, /aviso \[dato personal omitido\] fin/);
    assert.doesNotMatch(image, /aaaa|example\.com/);
  }
});

test("un hueco de dos horas en tres días de tráfico se sigue viendo en el histórico", () => {
  const start = Date.parse("2026-01-02T00:00:00Z");
  const quarterHour = 15 * 60 * 1000;
  const gapStart = 100;
  const points = Array.from({ length: 289 }, (_, index) => index)
    .filter((index) => index <= gapStart || index >= gapStart + 8)
    .map((index) => ({ publishedAt: new Date(start + index * quarterHour).toISOString(), value: "fluido" }));
  const svg = renderHistoryChart({ layer: "traffic", series: [{ identity: "t-1", label: "Tramo 1", points }] });
  const circles = [...svg.matchAll(/<circle cx="(\d+)" cy="\d+" r="([\d.]+)"/g)].map(([, cx, radius]) => ({ cx: Number(cx), radius: Number(radius) }));

  assert.equal((svg.match(/<polyline/g) ?? []).length, 2);
  const clear = circles[gapStart + 1].cx - circles[gapStart].cx - circles[gapStart].radius * 2;
  assert.ok(clear >= 2, `quedan ${clear} unidades entre los puntos del hueco`);
});
