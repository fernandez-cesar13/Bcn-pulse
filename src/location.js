const LOCATION_VIEW_SIZE = 25;

export function centerMapViewport(position, projection) {
  const { x, y } = projection.project([position.longitude, position.latitude]);
  const half = LOCATION_VIEW_SIZE / 2;
  return `${x - half} ${y - half} ${LOCATION_VIEW_SIZE} ${LOCATION_VIEW_SIZE}`;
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
