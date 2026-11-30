Status: ready-for-agent

# BCN Pulse — Primera versión

## Problem Statement

Los vecinos de Barcelona necesitan datos verificables para entender y comunicar problemas de su barrio, como mala calidad del aire, falta de bicicletas, tráfico o nuevas obras. Aunque el Ayuntamiento publica estos datos, están dispersos, tienen distintos formatos y no ofrecen una visión histórica sencilla.

La fundación necesita una forma pública, comprensible y accesible de consultar esos datos sin presentar estimaciones como mediciones, con un coste de infraestructura inferior a 30 €/mes.

## Solution

Crear BCN Pulse, una aplicación web pública y responsive que reúna cuatro **Capas** de datos oficiales:

- Bicing: bicicletas mecánicas, bicicletas eléctricas y anclajes libres por **Estación**.
- Calidad del aire: **Estaciones de medición** oficiales con categorías de calidad basadas en el índice oficial.
- Tráfico: estado de cada **Tramo** principal publicado.
- Obras: ubicación, descripción, fechas publicadas y afectación.

La aplicación permitirá consultar las capas sobre un mapa de Barcelona, seleccionar cualquiera de los 73 **Barrios**, ver un **Resumen de barrio** y consultar sus gráficos históricos. También permitirá crear **Alertas** por correo y descargar **Exportaciones** en imagen o CSV.

La aplicación mostrará siempre la **Procedencia** y la hora publicada por la **Fuente canónica**. No interpolará ni inventará valores. Cuando falten datos, lo indicará explícitamente.

## User Stories

1. As a vecino de Barcelona, I want to open a public map without registering, so that I can explore local data immediately.
2. As a vecino, I want to see Barcelona centred on the map, so that I can orient myself before choosing a barrio.
3. As a vecino, I want the first visit to start with no data layers active, so that I can choose exactly what information to inspect.
4. As a returning vecino, I want my last layer selection remembered in my browser, so that I can continue where I left off.
5. As a vecino, I want to activate and deactivate each Capa independently, so that I can compare only the information relevant to me.
6. As a vecino, I want to see available mechanical bicycles at each Bicing station, so that I can understand local availability.
7. As a vecino, I want to see available electric bicycles at each Bicing station, so that I can distinguish electric availability.
8. As a vecino, I want to see free docking points at each Bicing station, so that I can understand return capacity.
9. As a vecino, I want Bicing data to be refreshed at least every five minutes under normal conditions, so that the map reflects recent conditions.
10. As a vecino, I want to see official air-quality stations as points, so that I know where the readings were actually made.
11. As a vecino, I want air quality expressed as good, fair or bad using official thresholds, so that I can understand the reading without interpreting pollutant units.
12. As a vecino, I want air quality to include text and an icon as well as colour, so that I can understand it without relying on colour perception.
13. As a vecino, I want to see the pollutant values and their official units when available, so that I can inspect the underlying observation.
14. As a vecino, I want to see the nearest air-quality station when my barrio has no station inside it, so that I can still find relevant nearby information.
15. As a vecino, I want the interface to state the distance to a nearby station, so that I do not mistake its reading for a measurement of the entire barrio.
16. As a vecino, I want any air-quality reference zone clearly labelled as a reference area, so that I do not interpret it as interpolated coverage.
17. As a vecino, I want to see the official traffic state for each published main-road Tramo, so that I can understand where traffic is fluid, dense, congested or cut off.
18. As a vecino, I want traffic states shown by Tramo, so that the application does not turn categories into artificial numeric measurements.
19. As a vecino, I want a traffic summary to count Tramos by state, so that I can understand the overall situation in my barrio.
20. As a vecino, I want to see each published work's location, so that I can find it on the map.
21. As a vecino, I want to see a work's description, so that I can understand what is happening.
22. As a vecino, I want to see published start and end dates for a work, so that I can understand its expected duration.
23. As a vecino, I want to see whether a work affects the road, pavement or both when the source provides that information, so that I can understand its practical impact.
24. As a vecino, I want missing work dates labelled as unpublished rather than guessed, so that I can trust the information.
25. As a vecino, I want to select any of the 73 official Barrios, so that I can inspect the area that matters to me.
26. As a vecino, I want the selected Barrio clearly identified, so that I know which area the summary refers to.
27. As a vecino, I want a Resumen de barrio with the current state of every available Capa, so that I can understand the area without opening every map marker.
28. As a vecino, I want the summary to show Bicing totals, traffic counts, nearby air-quality stations and active works, so that it gives me a useful overview.
29. As a vecino, I want the summary to show each layer's published update time, so that I can judge how current it is.
30. As a vecino, I want to see when a layer is stale, so that I do not mistake an old observation for a current one.
31. As a vecino, I want a barrio with no elements to say that there are no active elements, so that this is distinct from a technical lack of data.
32. As a vecino, I want a barrio without available readings to say that data is unavailable, so that absence is not interpreted as a clean result.
33. As a vecino, I want to view the published historical data available for a Capa, so that I can understand change over time.
34. As a vecino, I want BCN Pulse to retain observations from launch for sources without published history, so that those sources become historically useful over time.
35. As a vecino, I want historical graphs to identify their stations, Tramos or works, so that multiple observations are not presented as one invented territorial value.
36. As a vecino, I want historical gaps shown as gaps, so that missing observations are not confused with interpolated values.
37. As a vecino, I want Bicing history by station for mechanical bicycles, electric bicycles and free docks, so that I can compare local availability over time.
38. As a vecino, I want traffic history by Tramo and state, so that I can see changes without an artificial numeric score.
39. As a vecino, I want work history as a timeline of published works and state changes, so that I can understand activity without an invented metric.
40. As a vecino, I want every observation and graph to identify its Fuente canónica, so that I can verify the origin.
41. As a vecino, I want the application to show the hour published by the source, so that I can judge the freshness of the source data.
42. As a vecino, I want missing publication times identified explicitly, so that the application never substitutes its own receipt time as the source time.
43. As a vecino, I want source limitations and coverage documented publicly, so that I understand what the application can and cannot claim.
44. As a vecino, I want the application to show the last valid observation with a stale warning when a source is delayed, so that a temporary source failure does not erase useful context.
45. As a vecino, I want an unavailable layer with no prior valid observation to say that data is unavailable, so that the interface does not fabricate a fallback.
46. As a vecino, I want to configure an Alerta for bad air in a Barrio, so that I can be informed without checking the map constantly.
47. As a vecino, I want to configure an Alerta for a new work in a Barrio, so that I can learn when a previously unseen work appears.
48. As a vecino, I want one Alerta per condition and Barrio, so that each subscription has a clear meaning.
49. As a vecino, I want to confirm my email before receiving alerts, so that alerts are not sent to an address without control of it.
50. As a vecino, I want to receive at most one email per Alerta per day, so that repeated source updates do not become spam.
51. As a vecino, I want an active condition to send at most one daily notice in Europe/Madrid time, so that the limit is predictable.
52. As a vecino, I want a condition to be eligible again after it recovers and activates again, so that a new event is not suppressed forever.
53. As a vecino, I want a new work identified by its official identifier, so that a temporary source disappearance does not create a duplicate alert.
54. As a vecino, I want a new work alert to state when its start date is unpublished, so that the email is honest about missing information.
55. As a vecino, I want every alert email to include the Barrio, event, source time, BCN Pulse link and official-source link, so that I can verify it.
56. As a vecino, I want to cancel one Alerta from its email, so that I can stop only the notification I no longer need.
57. As a vecino, I want to cancel all alerts with one clear action, so that I can stop all email communication quickly.
58. As a vecino, I want a permanent email bounce to pause the relevant Alerta, so that the system does not retry indefinitely.
59. As a vecino, I want to reactivate a paused Alerta only after explicitly confirming my email, so that the system does not resume delivery unexpectedly.
60. As a vecino, I want to register with only my email address, so that the service collects the minimum personal data needed.
61. As a vecino, I want unsubscribing to remove active subscription data, so that I retain control over my information.
62. As a vecino, I want the application not to reveal whether another email is registered, so that registration does not expose personal information.
63. As a vecino, I want to download the currently filtered graph as an image, so that I can include it in a presentation.
64. As a vecino, I want to download the currently filtered data as UTF-8 CSV, so that I can analyse or share it.
65. As a vecino, I want exports to include descriptive headers and source context, so that the downloaded data remains understandable.
66. As a vecino, I want exports to contain only public data, so that no personal or operational information is disclosed.
67. As a vecino, I want to use the interface in Catalan, so that I can access it in the foundation's primary local language.
68. As a vecino, I want to use the interface in Spanish, so that I can access it in the other required language.
69. As a vecino, I want the initial language to follow my browser when it is Catalan or Spanish, so that the first visit feels natural.
70. As a vecino, I want to choose and persist my language manually, so that it remains stable across visits.
71. As a vecino, I want a browser using another language to start in Spanish, so that the application always has a predictable fallback.
72. As a vecino, I want the map and summaries to work on a mid-range mobile over a normal 4G connection, so that the product is useful to the expected audience.
73. As a vecino, I want the map to remain usable while layers load independently, so that one slow source does not block the whole product.
74. As a vecino, I want the product to work on current mobile Safari and Chrome, so that common mobile devices are supported.
75. As a vecino, I want the product to work on current Chrome, Safari, Firefox and Edge desktop browsers, so that mobile-first does not mean mobile-only.
76. As a vecino, I want to use the map without granting location access, so that location remains optional.
77. As a vecino, I want to opt into device location explicitly, so that I can centre the map near me when useful.
78. As a vecino, I want my location not to be stored, so that the convenience feature does not create a location history.
79. As a vecino, I want to find a Barrio manually when location is unavailable, so that I retain a privacy-preserving alternative.
80. As a vecino, I want the map base provider and data sources attributed visibly, so that the project credits its inputs.
81. As a vecino, I want the public methodology page to explain source coverage, frequency, gaps and failure behaviour, so that I can assess credibility.
82. As a miembro de la fundación, I want aggregated privacy-respecting analytics, so that I can understand use without tracking individuals.
83. As a miembro de la fundación, I want no non-essential tracking cookies by default, so that the public service respects privacy.
84. As a miembro de la fundación, I want monthly cost alerts before infrastructure exceeds 30 €/month, so that the service remains affordable.
85. As a miembro de la fundación, I want the foundation to own hosting, email and provider accounts, so that the project does not depend on one developer.
86. As a miembro de la fundación, I want a technical contact to receive source and delivery failures, so that operational problems can be investigated.
87. As a miembro de la fundación, I want a documented manual verification process against official sources, so that I can explain how correctness was checked.
88. As a miembro de la fundación, I want the application to preserve versioned Barrio geometries, so that historical interpretation remains auditable.
89. As a miembro de la fundación, I want the source canónica selected per Capa, so that contradictory official sources have a predictable resolution.
90. As a miembro de la fundación, I want March treated as a presentation opportunity rather than a contractual deadline, so that quality and honesty are not sacrificed to a date.

## Implementation Decisions

- The seam for testing is the observable product boundary from source ingestion through public query, historical display, export and email alert delivery. External official sources are replaced with fixtures in tests.
- The first version is a public, responsive application. Registration is required only for email alerts; map, historical views and exports remain public.
- A single source canónica is selected per Capa. Conflicting sources do not get silently merged.
- The ingestion boundary normalises source observations while preserving source identity, source-published time, original units where relevant, source limitations and the source identifier.
- The application displays source-published time only. If a source has no published time, the interface states that it is unavailable instead of substituting BCN Pulse receipt time.
- Source-specific freshness thresholds mark data as stale while retaining the last valid observation: Bicing 10 minutes, traffic 15 minutes, air quality 1 hour and works 24 hours.
- A source outage never creates observations. The last valid observation remains visible with a stale warning; if there has never been a valid observation, the layer reports unavailable. Missing intervals remain gaps.
- Official Barrio geometries and names are versioned. The 73 official Barrios are the unit for selection, summaries, historical views and alerts.
- Air quality is represented by official stations. A nearby station may be shown with its exact distance and a labelled zona de referencia; it is never presented as a measurement of the Barrio and no interpolation is performed.
- Bicing history is represented by station for mechanical bicycles, electric bicycles and free docks. Barrio summaries may show sums of stations, explicitly labelled as aggregates.
- Traffic history is represented by Tramo and categorical state. Barrio summaries may count Tramos by state but do not assign artificial numeric scores.
- Works are represented by published work records and their timeline. A work is new when its stable official identifier has not previously been observed; a missing date remains missing.
- Historical views use published history where available and retain new observations from launch for sources without history. Graphs preserve gaps and observation units.
- The map has no active data Capa on the first visit and remembers the user's last layer selection locally on subsequent visits. Location access is explicit, optional and never stored.
- Marker clustering, per-layer visibility controls and accessible mobile panels prevent overlapping layers from hiding each other.
- Alerts are independent per condition and Barrio. The first version supports bad air and new works, delivered by verified email.
- Alert evaluation runs after the relevant ingestion, is deduplicated per condition and day in Europe/Madrid, and can notify again after recovery and reactivation.
- Email uses one-use, expiring confirmation links; it does not use passwords and does not reveal whether an address already exists. Permanent bounces pause alerts until explicit reconfirmation.
- Unsubscribe links cancel the current alert and provide a separate all-alerts action. Active subscription data is removed on full cancellation except for the minimum suppression record required to prevent accidental re-enrolment or demonstrate consent.
- Exports represent the currently selected Barrio, Capa and period. Image and UTF-8 CSV exports include source context and never contain personal data. XLSX is not part of the first version.
- The application supports Catalan and Spanish, chooses a browser-supported initial language, falls back to Spanish for other browser languages and persists manual choice. English is prepared for later but not delivered.
- Accessibility targets WCAG 2.2 AA. Colour is never the only carrier of meaning; labels, icons, keyboard access, focus, contrast and semantic labelling are required.
- The public interface is responsive on desktop and mobile and is tested on current Chrome, Safari, Firefox and Edge plus mobile Safari and Chrome. The primary mobile experience should become usable within three seconds on a mid-range device over typical 4G, without waiting for every layer.
- The map provider and official data sources must have compatible licences and visible attribution. A public methodology page documents coverage, frequency, limitations, source failures and versioned Barrio data.
- Infrastructure uses managed services with free or low-cost tiers where practical, with migration-friendly boundaries, budget alerts and a normal monthly target below 30 €/month.
- The foundation owns provider, hosting and email accounts; technical access is delegated. A configurable technical contact receives ingestion and delivery failures.

## Testing Decisions

- Tests verify external behaviour at the confirmed product seam, not internal classes, storage details or framework choices.
- Source fixtures represent fresh data, stale data, missing timestamps, invalid records, source outages, contradictory source values, stable identifiers, changing identifiers and gaps.
- Ingestion tests verify that each Capa uses its Fuente canónica, preserves source-published time and provenance, rejects invented/interpolated values, handles missing fields honestly and retains only valid observations.
- Map and layer tests verify independent visibility, no initial active data layer, persisted layer preference, marker clustering, mobile panel behaviour and the four layer-specific representations.
- Barrio tests verify all 73 official Barrio selections, versioned geometry use, empty-versus-unavailable states, nearby air station distance and explicit aggregation rules.
- Historical tests verify published backfill, capture from launch, per-station/per-Tramo/per-work series, preserved gaps and no artificial territorial interpolation.
- Alert tests verify email confirmation, bad-air and new-work conditions, stable work identifier deduplication, recovery/reactivation, Europe/Madrid daily limits, bounce pausing, one-alert and all-alert unsubscribe, and suppression of personal-data leakage.
- Export tests verify current filters, image output, UTF-8 CSV headers, provenance context and absence of email/subscription data.
- Accessibility tests verify keyboard navigation, focus, contrast, semantic labelling, non-colour status communication and screen-reader interpretation of stale/unavailable states.
- Performance and compatibility tests verify usable initial interaction within three seconds under a representative mid-range mobile/4G profile and behaviour in the agreed browsers.
- Operational tests verify source failure warnings, technical notifications, retry limits, cost alert configuration and account ownership documentation.
- Launch verification includes at least three manual comparisons at different moments against official sources, successful alert delivery, one-click unsubscribe, mobile use and an infrastructure-cost estimate below 30 €/month.

## Out of Scope

- Historical map timeline showing the whole map as it appeared on a past date.
- Telegram or other alert channels beyond email.
- English interface, though the translation structure must not prevent adding it later.
- XLSX export; the first version provides image and UTF-8 CSV.
- Administrative dashboard for managing sources, users, subscriptions or errors.
- User accounts for map browsing, historical browsing or exports.
- Interpolated air-quality surfaces, heat maps or invented Barrio-level measurements.
- Numeric traffic scores derived from categorical traffic states.
- District-level summaries as the primary product view.
- Real-time, second-by-second updates.
- Source polling directly from each user's browser.
- Storing device location.
- Individual behavioural tracking or non-essential tracking cookies by default.

## Further Notes

- The project has no implementation yet; the first implementation should preserve the single product seam and establish fixture-backed acceptance tests before binding to live sources.
- Source selection, exact endpoint contracts, licensing and current API limits must be verified during implementation before adapters are finalised.
- The foundation must approve privacy, consent, unsubscribe and email copy before public alert activation.
- The March event is an optional presentation opportunity, not a delivery deadline.
