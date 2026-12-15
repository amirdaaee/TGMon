"use client";

import { assetUrl } from "@/lib/config";
import { formatDuration } from "@/lib/format";
import { parseSpriteVtt, type SpriteCue } from "@/lib/vtt";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from "react";
import { PlaceholderThumb } from "./PlaceholderThumb";

/** A parsed sprite sheet: frame cues plus the sheet's full pixel size. */
type Sheet = {
  url: string;
  cues: SpriteCue[];
  width: number;
  height: number;
};

/** Sprite sheets are large, so keep parsed VTTs around for the session. */
const sheetCache = new Map<string, Promise<Sheet | null>>();

function loadSheet(
  vttKey: string | null | undefined,
  spriteKey: string | null | undefined,
): Promise<Sheet | null> {
  const vttUrl = assetUrl(vttKey);
  const spriteUrl = assetUrl(spriteKey);
  if (!vttUrl || !spriteUrl) {
    return Promise.resolve(null);
  }
  const cached = sheetCache.get(vttUrl);
  if (cached) {
    return cached;
  }
  const pending = fetch(vttUrl)
    .then((res) => (res.ok ? res.text() : Promise.reject(new Error("vtt"))))
    .then((text) => {
      const cues = parseSpriteVtt(text);
      if (cues.length === 0) {
        return null;
      }
      let width = 0;
      let height = 0;
      for (const cue of cues) {
        width = Math.max(width, cue.x + cue.w);
        height = Math.max(height, cue.y + cue.h);
      }
      return { url: spriteUrl, cues, width, height } satisfies Sheet;
    })
    .catch(() => null);
  sheetCache.set(vttUrl, pending);
  return pending;
}

/** Time each sprite frame is held while previewing. */
const FRAME_MS = 1000;
/** Ignore drive-by pointer movement across a grid of thumbnails. */
const HOVER_INTENT_MS = 140;
/** How long a finger must rest on a thumbnail before it previews. */
const HOLD_MS = 320;
/** Sideways travel on the thumbnail that counts as a deliberate sweep. */
const SWEEP_PX = 28;
/** A finger travelling further than this is scrolling, not asking to peek. */
const MOVE_CANCEL_PX = 10;

/**
 * A preview keeps looping until something else claims it, so the whole page
 * shares one running preview rather than every card animating at once.
 */
type PreviewHandle = { stop: () => void };

let runningPreview: PreviewHandle | null = null;

function claimPreview(handle: PreviewHandle) {
  if (runningPreview !== null && runningPreview !== handle) {
    runningPreview.stop();
  }
  runningPreview = handle;
}

function releasePreview(handle: PreviewHandle) {
  if (runningPreview === handle) {
    runningPreview = null;
  }
}

type Props = {
  sprite?: string | null;
  vtt?: string | null;
  poster?: string | null;
  duration?: number;
  /** Smaller duration readout for compact list rows. */
  compact?: boolean;
};

/**
 * Thumbnail that loops through the video's sprite frames once previewing
 * starts — on hover, keyboard focus, press-and-hold, or a sideways sweep.
 * It keeps looping until another thumbnail takes over or it leaves the
 * viewport, and falls back to the still poster when no sprite is available.
 */
export function SpriteThumb({
  sprite,
  vtt,
  poster,
  duration = 0,
  compact = false,
}: Props) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [index, setIndex] = useState(0);
  const [active, setActive] = useState(false);
  const requested = useRef(false);
  const activeRef = useRef(false);
  const intent = useRef<number | null>(null);
  const hold = useRef<number | null>(null);
  const gesture = useRef(false);
  const swallowClick = useRef(false);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const handle = useRef<PreviewHandle>({ stop: () => {} });

  const stopPreview = useCallback(() => {
    activeRef.current = false;
    setActive(false);
    setIndex(0);
    releasePreview(handle.current);
  }, []);

  useEffect(() => {
    handle.current.stop = stopPreview;
  }, [stopPreview]);

  function clearHold() {
    if (hold.current !== null) {
      window.clearTimeout(hold.current);
      hold.current = null;
    }
  }

  function motionAllowed() {
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function startPreview() {
    if (activeRef.current) {
      return;
    }
    activeRef.current = true;
    claimPreview(handle.current);
    setActive(true);
    setIndex(0);
    if (requested.current || !vtt || !sprite) {
      return;
    }
    requested.current = true;
    const spriteUrl = assetUrl(sprite);
    if (spriteUrl) {
      // Warm the sheet download while the VTT is in flight.
      const preload = new Image();
      preload.src = spriteUrl;
    }
    void loadSheet(vtt, sprite).then((next) => {
      if (next) {
        setSheet(next);
      }
    });
  }

  function activate() {
    if (activeRef.current || intent.current !== null) {
      return;
    }
    // Hover mode needs a pointer that can rest on the thumbnail.
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      return;
    }
    if (!motionAllowed()) {
      return;
    }
    intent.current = window.setTimeout(() => {
      intent.current = null;
      startPreview();
    }, HOVER_INTENT_MS);
  }

  function startTouchHold(e: ReactPointerEvent) {
    if (e.pointerType === "mouse") {
      return;
    }
    if (activeRef.current) {
      // Already looping: a tap here should just open the video.
      return;
    }
    clearHold();
    gesture.current = false;
    swallowClick.current = false;
    pressOrigin.current = { x: e.clientX, y: e.clientY };
    hold.current = window.setTimeout(() => {
      hold.current = null;
      if (!motionAllowed()) {
        return;
      }
      gesture.current = true;
      if ("vibrate" in navigator) {
        navigator.vibrate(8);
      }
      startPreview();
    }, HOLD_MS);
  }

  function trackTouchMove(e: ReactPointerEvent) {
    const origin = pressOrigin.current;
    if (!origin) {
      return;
    }
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    if (!gesture.current && Math.abs(dx) > SWEEP_PX && Math.abs(dx) > Math.abs(dy) * 1.4) {
      // A sideways sweep is a preview gesture, not a scroll.
      clearHold();
      pressOrigin.current = null;
      if (!motionAllowed()) {
        return;
      }
      gesture.current = true;
      if ("vibrate" in navigator) {
        navigator.vibrate(6);
      }
      startPreview();
      return;
    }
    if (Math.hypot(dx, dy) > MOVE_CANCEL_PX) {
      // The finger is scrolling, so this is not a request to peek.
      clearHold();
      pressOrigin.current = null;
    }
  }

  function endTouch() {
    clearHold();
    pressOrigin.current = null;
    if (!gesture.current) {
      return;
    }
    gesture.current = false;
    // The gesture already started the preview; it should not open the video.
    swallowClick.current = true;
  }

  function onClick(e: ReactMouseEvent) {
    if (!swallowClick.current) {
      return;
    }
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  }

  useEffect(() => {
    if (!active || !sheet || sheet.cues.length < 2) {
      return;
    }
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % sheet.cues.length);
    }, FRAME_MS);
    return () => window.clearInterval(id);
  }, [active, sheet]);

  useEffect(() => {
    const el = root.current;
    if (!el) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => !entry.isIntersecting)) {
          stopPreview();
        }
      },
      { threshold: 0 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [stopPreview]);

  useEffect(
    () => () => {
      if (intent.current !== null) {
        window.clearTimeout(intent.current);
      }
      if (hold.current !== null) {
        window.clearTimeout(hold.current);
      }
      if (activeRef.current) {
        stopPreview();
      }
    },
    [stopPreview],
  );

  const frame = sheet && active ? sheet.cues[index % sheet.cues.length] : null;

  const style = useMemo(() => {
    if (!sheet || !frame) {
      return null;
    }
    // Percentages scale the sheet to the box without measuring it; the
    // position percentage is the frame offset across the sheet's spare room.
    const spanX = sheet.width - frame.w;
    const spanY = sheet.height - frame.h;
    return {
      backgroundImage: `url("${sheet.url}")`,
      backgroundSize: `${(sheet.width / frame.w) * 100}% ${
        (sheet.height / frame.h) * 100
      }%`,
      backgroundPosition: `${spanX > 0 ? (frame.x / spanX) * 100 : 0}% ${
        spanY > 0 ? (frame.y / spanY) * 100 : 0
      }%`,
    };
  }, [sheet, frame]);

  return (
    <div
      ref={root}
      className="absolute inset-0 select-none [-webkit-touch-callout:none]"
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") {
          // A mouse arriving means any pending touch click is over.
          swallowClick.current = false;
          activate();
        }
      }}
      onPointerLeave={() => {
        // Dropping the pending intent keeps a quick pass over the grid from
        // starting a preview the pointer has already left.
        if (intent.current !== null) {
          window.clearTimeout(intent.current);
          intent.current = null;
        }
      }}
      onPointerDown={startTouchHold}
      onPointerMove={trackTouchMove}
      onPointerUp={endTouch}
      onPointerCancel={endTouch}
      onContextMenu={(e) => {
        // Press-and-hold is a preview gesture here, so it must not also raise
        // the browser's "open in new tab" menu.
        if (pressOrigin.current || gesture.current) {
          e.preventDefault();
        }
      }}
      onClick={onClick}
      onFocus={(e) => {
        // Keyboard focus only: a tap focuses the link too, and that should not
        // pull down a sprite sheet on the way to the watch page.
        if (e.target instanceof Element && e.target.matches(":focus-visible")) {
          activate();
        }
      }}
    >
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={poster}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
        />
      ) : (
        <PlaceholderThumb duration={duration} className="h-full w-full" />
      )}
      {style ? (
        <div
          aria-hidden
          className="absolute -inset-px bg-no-repeat"
          style={style}
        />
      ) : null}
      {duration > 0 ? (
        <span
          className={`absolute rounded-thumb bg-overlay/80 tabular-nums text-overlay-fg ${
            compact
              ? "right-1 bottom-1 px-1 py-0.5 text-[10px]"
              : "right-2 bottom-2 px-1.5 py-0.5 text-[11px]"
          }`}
        >
          {formatDuration(duration)}
        </span>
      ) : null}
    </div>
  );
}
