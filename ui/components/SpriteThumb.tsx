"use client";

import { assetUrl } from "@/lib/config";
import { formatDuration } from "@/lib/format";
import { parseSpriteVtt, type SpriteCue } from "@/lib/vtt";
import { useEffect, useMemo, useRef, useState } from "react";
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

/** Whole sheet visited in roughly this long while hovering a thumbnail. */
const SWEEP_MS = 7000;
const MIN_STEP_MS = 120;
const MAX_STEP_MS = 1000;
/** Ignore drive-by pointer movement across a grid of thumbnails. */
const HOVER_INTENT_MS = 140;
/** How long a finger must rest on a thumbnail before it previews. */
const HOLD_MS = 320;
/** Keep scrubbing after release, since the finger covers the image while held. */
const LINGER_MS = 2600;
/** A finger travelling further than this is scrolling, not asking to peek. */
const MOVE_CANCEL_PX = 10;

type Props = {
  sprite?: string | null;
  vtt?: string | null;
  poster?: string | null;
  duration?: number;
  /** Smaller duration readout for compact list rows. */
  compact?: boolean;
};

/**
 * Thumbnail that scrubs through the video's sprite frames while hovered or
 * focused. Falls back to the still poster when no sprite is available.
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
  const linger = useRef<number | null>(null);
  const heldLong = useRef(false);
  const swallowClick = useRef(false);
  const pressOrigin = useRef<{ x: number; y: number } | null>(null);

  function clearHold() {
    if (hold.current !== null) {
      window.clearTimeout(hold.current);
      hold.current = null;
    }
  }

  function clearLinger() {
    if (linger.current !== null) {
      window.clearTimeout(linger.current);
      linger.current = null;
    }
  }

  function startPreview() {
    activeRef.current = true;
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

  function motionAllowed() {
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function activate() {
    if (activeRef.current || intent.current !== null) {
      return;
    }
    // Scrubbing is a dense frame swap, so hover mode needs a pointer that can
    // rest on the thumbnail.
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
    clearLinger();
    clearHold();
    heldLong.current = false;
    swallowClick.current = false;
    pressOrigin.current = { x: e.clientX, y: e.clientY };
    hold.current = window.setTimeout(() => {
      hold.current = null;
      if (!motionAllowed()) {
        return;
      }
      heldLong.current = true;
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
    const moved = Math.hypot(e.clientX - origin.x, e.clientY - origin.y);
    if (moved > MOVE_CANCEL_PX) {
      // The finger is scrolling, so this is not a request to peek.
      clearHold();
      pressOrigin.current = null;
    }
  }

  function endTouch() {
    clearHold();
    pressOrigin.current = null;
    if (!heldLong.current) {
      return;
    }
    heldLong.current = false;
    // The press already showed the preview; it should not also open the video.
    swallowClick.current = true;
    clearLinger();
    linger.current = window.setTimeout(() => {
      linger.current = null;
      deactivate();
    }, LINGER_MS);
  }

  function onClick(e: ReactMouseEvent) {
    if (!swallowClick.current) {
      return;
    }
    swallowClick.current = false;
    e.preventDefault();
    e.stopPropagation();
  }

  function deactivate() {
    if (intent.current !== null) {
      window.clearTimeout(intent.current);
      intent.current = null;
    }
    if (!activeRef.current) {
      return;
    }
    activeRef.current = false;
    setActive(false);
    setIndex(0);
  }

  useEffect(
    () => () => {
      if (intent.current !== null) {
        window.clearTimeout(intent.current);
      }
      if (hold.current !== null) {
        window.clearTimeout(hold.current);
      }
      if (linger.current !== null) {
        window.clearTimeout(linger.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!active || !sheet || sheet.cues.length < 2) {
      return;
    }
    const step = Math.min(
      MAX_STEP_MS,
      Math.max(MIN_STEP_MS, SWEEP_MS / sheet.cues.length),
    );
    const id = window.setInterval(() => {
      setIndex((current) => (current + 1) % sheet.cues.length);
    }, step);
    return () => window.clearInterval(id);
  }, [active, sheet]);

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

  const readout = frame ? formatDuration(frame.start) : null;

  return (
    <div
      className="absolute inset-0 select-none [-webkit-touch-callout:none]"
      onPointerEnter={(e) => {
        if (e.pointerType !== "touch") {
          // A mouse arriving means any pending touch click is over.
          swallowClick.current = false;
          activate();
        }
      }}
      onPointerLeave={(e) => {
        // Touch browsers fire a leave right after release; the press preview
        // needs to survive that so the frames are visible past the finger.
        if (e.pointerType !== "touch") {
          deactivate();
        }
      }}
      onPointerDown={startTouchHold}
      onPointerMove={trackTouchMove}
      onPointerUp={endTouch}
      onPointerCancel={endTouch}
      onContextMenu={(e) => {
        // A long press is the preview gesture here, so it must not also raise
        // the browser's "open in new tab" menu.
        if (pressOrigin.current || heldLong.current) {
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
      onBlur={deactivate}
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
      {duration > 0 || readout ? (
        <span
          className={`absolute rounded-thumb bg-overlay/80 tabular-nums text-overlay-fg ${
            compact
              ? "right-1 bottom-1 px-1 py-0.5 text-[10px]"
              : "right-2 bottom-2 px-1.5 py-0.5 text-[11px]"
          }`}
        >
          {readout ?? formatDuration(duration)}
        </span>
      ) : null}
    </div>
  );
}
