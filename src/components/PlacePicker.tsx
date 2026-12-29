"use client";

import { LocateFixed, MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { setPlace, UNNAMED, usePlace } from "@/hooks/usePlace";
import { searchPlaces } from "@/lib/spaceApis";

type Result = Awaited<ReturnType<typeof searchPlaces>>[number];

export default function PlacePicker() {
  const place = usePlace();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [results, setResults] = useState<Result[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Only the newest request may answer; a slow one must not overwrite a later choice.
  const request = useRef(0);
  useEffect(() => () => void request.current++, []);

  const finish = () => {
    request.current++;
    setEditing(false);
    setText("");
    setResults(null);
    setMessage(null);
  };

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    const mine = ++request.current;
    setResults(null);
    if (text.trim().length < 2) {
      setMessage("Type at least two letters of your city's name.");
      return;
    }
    setMessage("Searching");
    try {
      const found = await searchPlaces(text.trim());
      if (mine !== request.current) return;
      setResults(found);
      setMessage(found.length ? null : `No place called "${text.trim()}". Try the nearest larger town.`);
    } catch {
      if (mine !== request.current) return;
      setMessage("City search is not responding. Try again in a moment.");
    }
  };

  const locate = () => {
    const mine = ++request.current;
    setResults(null);
    if (!navigator.geolocation) {
      setMessage("This browser cannot share a location. Search for your city instead.");
      return;
    }
    setMessage("Finding your location. Your browser may ask for permission.");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (mine !== request.current) return;
        setPlace({
          name: UNNAMED,
          latitude: coords.latitude,
          longitude: coords.longitude,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        finish();
      },
      (error) => {
        if (mine !== request.current) return;
        setMessage(
          error.code === error.PERMISSION_DENIED
            ? "Location is blocked for this site. Allow it from the icon beside the address bar, or search for your city."
            : "Your location could not be found. Try again, or search for your city.",
        );
      },
      { timeout: 15_000, maximumAge: 600_000 },
    );
  };

  if (place && !editing) {
    return (
      <p className="flex items-center gap-2 text-neutral-200">
        <MapPin size={17} aria-hidden />
        {place.name === UNNAMED ? "Your location" : place.name}
        <button type="button" onClick={() => setEditing(true)} className="ml-1 text-sm text-neutral-300 underline decoration-white/30 underline-offset-4 hover:text-white">Change</button>
      </p>
    );
  }

  return (
    <div className="max-w-xl">
      <form onSubmit={search} className="flex flex-wrap gap-2">
        <label className="flex min-w-52 flex-1 items-center gap-2.5 rounded-full border border-white/10 bg-white/5 px-4 focus-within:border-white/40">
          <MapPin size={17} className="text-neutral-400" aria-hidden />
          <span className="sr-only">Your city</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Your city"
            autoComplete="off"
            className="w-full bg-transparent py-2.5 text-white outline-none placeholder:text-neutral-400"
          />
        </label>
        <button type="submit" className="rounded-full bg-white px-5 py-2.5 text-black hover:bg-neutral-200">Find</button>
        <button type="button" onClick={locate} className="round-btn" aria-label="Use my current location"><LocateFixed size={18} /></button>
        {place && <button type="button" onClick={finish} className="px-2 text-sm text-neutral-300 hover:text-white">Cancel</button>}
      </form>
      {message && <p role="status" className="mt-2 text-sm text-neutral-300">{message}</p>}
      {results && results.length > 0 && (
        <ul className="card mt-2 divide-y divide-white/8 overflow-hidden">
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="w-full px-4 py-2.5 text-left hover:bg-white/8"
                onClick={() => {
                  setPlace({ name: r.name, latitude: r.latitude, longitude: r.longitude, timezone: r.timezone });
                  finish();
                }}
              >
                <span className="text-white">{r.name}</span> <span className="text-sm text-neutral-400">{r.region}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-xs text-neutral-400">Saved in this browser only. City names from <a href="https://www.geonames.org" target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-2 hover:text-white">GeoNames</a>.</p>
    </div>
  );
}
