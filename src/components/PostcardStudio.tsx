"use client";

import { Download, ExternalLink } from "lucide-react";
import { useState } from "react";
import { useFeed } from "@/hooks/useFeed";
import { lat, lng, utcStamp } from "@/lib/format";
import { MARS_CAMERAS, ROVER_NAMES, type MarsRover } from "@/lib/mars";
import { renderPostcard } from "@/lib/postcard";
import { getApod, getMarsPhotos } from "@/lib/spaceApis";
import { Empty, Segmented, SignalPill, Skeleton } from "./ui";

export default function PostcardStudio() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ApodView />
      <MarsExplorer />
    </div>
  );
}

function ApodView() {
  const feed = useFeed("apod", getApod, { ttlMinutes: 60, pollSeconds: 1800 });
  const [hd, setHd] = useState(false);
  const a = feed.data;
  return (
    <section className="card min-w-0 p-5">
      <div className="mb-2 flex min-h-8 flex-wrap items-center gap-2">
        <h3 className="text-lg font-light text-white">Astronomy Picture of the Day</h3>
        <SignalPill feed={feed} />
        {a?.mediaType === "image" && a.hdurl && (
          <div className="ml-auto">
            <Segmented
              label="Image quality"
              value={hd ? "hd" : "sd"}
              onChange={(v) => setHd(v === "hd")}
              options={[{ value: "sd", label: "Standard" }, { value: "hd", label: "HD" }]}
            />
          </div>
        )}
      </div>
      {feed.loading && <Skeleton rows={5} />}
      {feed.failed && <Empty>NASA&apos;s picture of the day is not responding.</Empty>}
      {a && (
        <>
          {a.mediaType === "image" ? (
            <a href={a.hdurl ?? a.url} target="_blank" rel="noopener noreferrer">
              <img src={hd && a.hdurl ? a.hdurl : a.url} alt={a.title} className="h-96 w-full rounded-2xl bg-black object-contain" />
            </a>
          ) : a.mediaType === "video" && /^https:\/\/(www\.)?(youtube(-nocookie)?\.com|player\.vimeo\.com)\//.test(a.url) ? (
            <iframe src={a.url} title={a.title} allowFullScreen className="h-96 w-full rounded-2xl bg-black" />
          ) : a.mediaType === "video" && /^https:.*\.mp4$/.test(a.url) ? (
            <video src={a.url} controls className="h-96 w-full rounded-2xl bg-black" />
          ) : (
            <a href="https://apod.nasa.gov/apod/astropix.html" target="_blank" rel="noopener noreferrer" className="flex h-40 items-center justify-center gap-2 rounded-2xl bg-black text-base text-ember">
              View today&apos;s entry on NASA&apos;s site <ExternalLink size={14} aria-hidden />
            </a>
          )}
          <h4 className="mt-3 font-medium text-neutral-50">{a.title}</h4>
          <p className="text-sm text-neutral-400">
            <span className="">{a.date}</span>
            {a.credit && `, credit: ${a.credit}`}
          </p>
          {feed.note && <p className="mt-1 text-sm text-amber-300/80">{feed.note}</p>}
          <p className="mt-2 max-h-40 max-w-prose overflow-y-auto text-base leading-relaxed text-neutral-400" tabIndex={0}>
            {a.explanation}
          </p>
        </>
      )}
    </section>
  );
}

/** "All" costs six slow upstream queries, so start on the main colour camera. */
const firstCamera = (rover: MarsRover) => Object.keys(MARS_CAMERAS[rover])[0];

function MarsExplorer() {
  const [rover, setRover] = useState<MarsRover>("perseverance");
  const [camera, setCamera] = useState(firstCamera("perseverance"));
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const feed = useFeed(`mars-${rover}-${camera}`, () => getMarsPhotos(rover, camera), {
    ttlMinutes: 60,
    pollSeconds: 3600,
  });
  const photos = feed.data?.photos ?? [];
  const photo = photos.find((p) => p.id === photoId) ?? photos[0];
  const position = feed.data?.position ?? null;

  const download = async () => {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      const url = URL.createObjectURL(await renderPostcard(photo, position, rover));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${rover}-sol-${photo.sol}-postcard.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setError(`${e instanceof Error ? e.message : "Export failed"}. Try again or pick another photo.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card min-w-0 p-5">
      <div className="mb-2 flex min-h-8 flex-wrap items-center gap-2">
        <h3 className="text-lg font-light text-white">Mars rover raw photos</h3>
        <SignalPill feed={feed} />
        <div className="ml-auto">
          <Segmented
            label="Rover"
            value={rover}
            onChange={(r) => {
              setRover(r);
              setCamera(firstCamera(r));
            }}
            options={(Object.keys(ROVER_NAMES) as MarsRover[]).map((r) => ({ value: r, label: ROVER_NAMES[r] }))}
          />
        </div>
      </div>
      <div className="mb-3">
        <Segmented
          label="Camera"
          value={camera}
          onChange={setCamera}
          options={["All", ...Object.keys(MARS_CAMERAS[rover])].map((c) => ({ value: c, label: c }))}
        />
      </div>
      {feed.loading && <p className="text-sm text-neutral-400">Contacting NASA&apos;s raw image server, which can take up to 20 seconds</p>}
      {feed.loading && <Skeleton rows={5} />}
      {feed.failed && <Empty>The rover image feed is not responding.</Empty>}
      {feed.data && !photos.length && <Empty>No recent photos from this camera.</Empty>}
      {photo && (
        <>
          <img
            key={photo.id}
            src={photo.full}
            alt={`${photo.camera} view from ${ROVER_NAMES[rover]}, sol ${photo.sol}`}
            className="h-80 w-full rounded-2xl bg-black object-contain"
          />
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="text-sm text-neutral-400">
              <p>
                <span className="text-base text-neutral-100">Sol {photo.sol}</span> {photo.camera},{" "}
                <span className="">{utcStamp(photo.earthDate)}</span>
              </p>
              {position && (
                <p className="text-xs text-neutral-400">
                  Rover at {lat(position.latitude, 4)} {lng(position.longitude, 4)} (sol {position.sol})
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={download}
              disabled={busy}
              className="ml-auto flex items-center gap-2 rounded-full bg-white px-4 py-2 text-base text-black hover:bg-neutral-200 disabled:opacity-60"
            >
              <Download size={15} aria-hidden />
              {busy ? "Preparing postcard" : "Download Mission Postcard"}
            </button>
          </div>
          {error && <p role="alert" className="mt-2 text-base text-red-300">{error}</p>}
          <ul className="mt-3 flex gap-2 overflow-x-auto pb-2">
            {photos.map((p) => (
              <li key={p.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setPhotoId(p.id)}
                  aria-label={`${p.camera}, sol ${p.sol}`}
                  aria-pressed={p.id === photo.id}
                  className={`block overflow-hidden rounded border-2 -outline-offset-2 ${p.id === photo.id ? "border-ember" : "border-transparent opacity-70 hover:opacity-100"}`}
                >
                  <img src={p.thumb} alt="" loading="lazy" className="h-16 w-20 bg-neutral-800 object-cover" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
