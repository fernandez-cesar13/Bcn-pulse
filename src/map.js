function ringsFor(geometry) {
  if (geometry?.type === "Polygon") return geometry.coordinates;
  if (geometry?.type === "MultiPolygon") return geometry.coordinates.flat();
  return [];
}

export function createMapProjection(areas) {
  const points = areas.flatMap(({ geometry }) => ringsFor(geometry)).flat();
  const xs = points.map(([longitude]) => longitude);
  const ys = points.map(([, latitude]) => latitude);
  const bounds = Object.freeze({
    minLongitude: Math.min(...xs),
    maxLongitude: Math.max(...xs),
    minLatitude: Math.min(...ys),
    maxLatitude: Math.max(...ys)
  });

  return Object.freeze({
    bounds,
    project([longitude, latitude]) {
      return {
        x: (longitude - bounds.minLongitude) / (bounds.maxLongitude - bounds.minLongitude) * 100,
        y: (bounds.maxLatitude - latitude) / (bounds.maxLatitude - bounds.minLatitude) * 100
      };
    }
  });
}
