/**
 * Names a position from a list served with the site (GeoNames, towns of
 * 15,000 people or more), so coordinates are never sent to anyone.
 */
export async function nearestCity(latitude: number, longitude: number): Promise<string | null> {
  const response = await fetch("/cities.json");
  if (!response.ok) return null;
  // Flat list: name, latitude, longitude, name, latitude, ...
  const list = (await response.json()) as (string | number)[];
  const shrink = Math.cos((latitude * Math.PI) / 180);
  let name: string | null = null;
  let best = 0.9; // about 100 km; farther than that the name would mislead
  for (let i = 0; i < list.length; i += 3) {
    const across = Math.abs((list[i + 2] as number) - longitude);
    const d = Math.hypot((list[i + 1] as number) - latitude, Math.min(across, 360 - across) * shrink);
    if (d < best) {
      best = d;
      name = list[i] as string;
    }
  }
  return name;
}
