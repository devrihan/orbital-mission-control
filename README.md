# Orbital Mission Control

**[Open the live site](https://orbital-mission-control-three.vercel.app)**

[![A tour of the site: the live globe, the solar system, Saturn, riding with the ISS, and tonight's sky](docs/preview.webp)](https://orbital-mission-control-three.vercel.app)

Live space dashboard: ISS tracking, satellites, launches, asteroids, space weather, news and Mars rover photos on a 3D globe. Next.js (App Router), TypeScript, Tailwind, react-globe.gl, satellite.js.

    npm install
    cp .env.example .env.local   # add your NASA key from https://api.nasa.gov
    npm run dev                  # http://localhost:3000
    npm run build && npm start   # production

`NEXT_PUBLIC_NASA_API_KEY` is only read in server routes, so it does not end up in the browser bundle. Keep it that way: do not reference it from a client component.

## Where things are

- `src/lib/spaceApis.ts`: types, browser cache (`fetchWithCache`) and every feed
- `src/lib/server/upstream.ts`: server cache shared by all visitors, mirrored to the OS temp folder
- `src/app/api/*`: proxies for rate-limited, keyed or non-CORS sources
- `src/components/GlobeScene.tsx`: the 3D globe, its layers, the ISS chase camera and clicked-satellite orbits
- `src/lib/solarScene.ts`: the interactive solar system (three.js); `solarBodies.ts` holds its facts and texture links
- `src/lib/sky.ts`: ISS passes, Moon, planets and meteor showers, all worked out in the browser
- `src/lib/meaning.ts`: the "What does this mean?" texts and the daily briefing

- `src/components/TabBar.tsx`: bottom navigation below 1024px (four tabs plus More). Wider screens use the top pill in `MissionControl.tsx`. The phone summary tiles are `QuickLook` in `OverviewCards.tsx`.

## Sources that differ from the original brief

| Feed | Now uses | Why |
| --- | --- | --- |
| Mars photos | mars.nasa.gov raw image feeds | `api.nasa.gov/mars-photos` was shut down |
| Solar wind | NOAA `json/rtsw/rtsw_wind_1m.json` | `plasma-5-minute.json` was removed |
| APOD | NASA API, then science.nasa.gov | the API is often unavailable |

## Other sources

Solar System Scope planet maps via Wikimedia Commons (CC BY 4.0, keep the on-page credit), JPL Horizons (Voyagers), CelesTrak SATCAT (launch records), Open-Meteo (city search), GeoNames (`public/cities.json`, CC BY 4.0, names a detected location on the device), NASA on YouTube (ride-along video), IMO 2027 calendar (meteor showers).

## Limits

- CelesTrak serves each file once per 2 hours and answers 403 after that. A refused group is retried 2 hours later.
- Launch Library allows 15 requests per hour. Launches are cached for 20 minutes, the crew for 3 hours.
- On serverless hosting each instance has its own cache, so put a shared store behind `cached()` before heavy traffic.
- The two NASA stream IDs in `GlobeStage.tsx` (`STREAMS`) can change; the panel links to nasa.gov/live as a fallback.
- ISS pass times drift by a minute or so beyond a few days, and more after a station reboost.
