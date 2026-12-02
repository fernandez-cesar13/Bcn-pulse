// Lado del cuadrado que se encuadra alrededor de una ubicación fuera de los barrios, en metros.
const LOCATION_VIEW_METERS = 1500;

export function deviceLocationBounds(position, projection) {
  const { x, y } = projection.project([position.longitude, position.latitude]);
  const half = LOCATION_VIEW_METERS / 2;
  return { minX: x - half, minY: y - half, maxX: x + half, maxY: y + half };
}

export function requestApproximateLocation(geolocation) {
  if (typeof geolocation?.getCurrentPosition !== "function") return Promise.resolve({ status: "unavailable" });
  return new Promise((resolve) => {
    try {
      geolocation.getCurrentPosition((position) => {
        resolve({
          status: "granted",
          longitude: position.coords.longitude,
          latitude: position.coords.latitude
        });
      }, (error) => resolve({ status: error?.code === 1 ? "denied" : "unavailable" }), {
        enableHighAccuracy: false,
        maximumAge: 0,
        timeout: 10000
      });
    } catch {
      resolve({ status: "unavailable" });
    }
  });
}
