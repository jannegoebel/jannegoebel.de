import {
  ACESFilmicToneMapping,
  AmbientLight,
  DirectionalLight,
  ImageBitmapLoader,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  WebGLRenderer,
} from "three";
import earth2048 from "../../assets/earth/earth-2048.webp?url";
import earth4096 from "../../assets/earth/earth-4096.webp?url";
import {
  distanceToSplit,
  type Group,
  groupAt,
  groupingStep,
  groupPlaces,
  type Place,
} from "../../lib/globe/groups.ts";
import { flight, flightTime, glide, isResting } from "../../lib/globe/motion.ts";
import {
  cameraLatitude,
  directionOf,
  domeRadius,
  drag,
  FIELD_OF_VIEW,
  MAX_DISTANCE,
  MIN_DISTANCE,
  type Point,
  type Size,
  type View,
  zoom,
} from "../../lib/globe/view.ts";
import { listenToGestures } from "./gestures.ts";
import { createMarkers } from "./markers.ts";

/** Sharper than this nobody sees, but the battery feels it. */
const MAX_PIXEL_RATIO = 2;
/** After a hiccup the globe goes on from where it was; a slow device only draws fewer frames. */
const MAX_STEP = 250;
/** How long the browser gets to bring a lost WebGL context back. */
const RESTORE_TIME = 1_000;
/** Closer than this, in rem, two markers would cover each other and become one. */
const MARKER_GAP = 1.625;
/** A tap or click hits the closest marker within this many pixels. */
const REACH = 22;
/** How far from the edge, in rem, the controls beside the dome reach. */
const CONTROLS = 17;

/** How far one can still zoom, and whether the globe lies behind the controls. */
export interface GlobeZoom {
  closest: boolean;
  farthest: boolean;
  behindControls: boolean;
}

export interface GlobeOptions {
  places: Place[];
  view: View;
  chosen: string | null;
  /** `prefers-reduced-motion`: no glide, and flights arrive at once. */
  reducedMotion: boolean;
  /** One place, or several that stay one marker however close one comes. */
  onSelect: (ids: string[]) => void;
  onZoom: (zoom: GlobeZoom) => void;
  onReady: () => void;
  /** The earth did not load. */
  onFailed: () => void;
  /** The WebGL context is gone for good: only a new globe helps, from where this one stood. */
  onLost: (view: View) => void;
}

/** What nobody can read from a canvas; the e2e tests ask its element for it. */
export interface GlobeStats {
  /** Frames drawn since the start; stands still while nothing moves. */
  frames: number;
  view: View;
  /** How often the browser took the WebGL context away. */
  losses: number;
}

export interface Globe {
  /** Turns to a place and marks it; null marks nothing. */
  choose: (id: string | null) => void;
  /** Comes closer by a factor of the height above the ground, or further away above 1. */
  zoomBy: (factor: number) => void;
  setReducedMotion: (reduced: boolean) => void;
  dispose: () => void;
}

type Motion =
  | { type: "none" }
  | { type: "glide"; velocity: Point }
  | { type: "flight"; from: View; to: View; elapsed: number };

/**
 * The upper half of a globe on the bottom edge of `stage`, with the camera and light of v2, or null
 * without WebGL. It draws only while something moves and somebody can see it.
 */
export function createGlobe(stage: HTMLElement, options: GlobeOptions): Globe | null {
  const { places, onSelect, onZoom, onReady, onFailed, onLost } = options;
  const canvas = document.createElement("canvas");
  // Asked for here and not by three.js, which throws and logs an error without WebGL.
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true, depth: true });
  if (!context) return null;
  canvas.className =
    "absolute inset-0 size-full cursor-grab touch-none select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]";
  canvas.ariaHidden = "true";
  stage.append(canvas);
  const markers = createMarkers(stage);

  const renderer = new WebGLRenderer({ canvas, context });
  renderer.toneMapping = ACESFilmicToneMapping;
  const scene = new Scene();
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 10);
  const material = new MeshLambertMaterial();
  const earth = new Mesh(new SphereGeometry(1, 96, 64), material);
  const sun = new DirectionalLight(0xffffff, 1);
  sun.position.set(5, 3, 5);
  scene.add(earth, new AmbientLight(0xffffff, 0.5), sun);

  let { view, chosen, reducedMotion } = options;
  let size: Size = { width: 0, height: 0 };
  /** The root's font size, which grows on large screens. */
  let rem = 16;
  let motion: Motion = { type: "none" };
  let isDragging = false;
  let hovered: string | null = null;
  let groups: Group[] = [];
  let grouping = "";
  let reported = "";
  let isReady = false;
  let isOnScreen = true;
  let isDisposed = false;

  let frame = 0;
  let last: number | null = null;
  let isLost = false;
  let restoring = 0;
  const stats: GlobeStats = { frames: 0, view, losses: 0 };
  Object.assign(canvas, { globeStats: () => ({ ...stats, view }) });

  // Drawing

  const others = () => places.filter(({ id }) => id !== chosen);

  function groupMarkers() {
    const key = [groupingStep(view.distance), size.width, size.height, rem, chosen].join();
    if (key === grouping) return;
    grouping = key;
    groups = groupPlaces(others(), view.distance, size, MARKER_GAP * rem);
    // The chosen place always stands alone.
    const place = places.find(({ id }) => id === chosen);
    if (place) groups.push({ ids: [place.id], center: place.coordinates });
    markers.set(groups);
  }

  function reportZoom() {
    const now: GlobeZoom = {
      closest: view.distance <= MIN_DISTANCE,
      farthest: view.distance >= MAX_DISTANCE,
      behindControls: domeRadius(view.distance, size) > size.width / 2 - CONTROLS * rem,
    };
    const key = Object.values(now).join();
    if (key === reported) return;
    reported = key;
    onZoom(now);
  }

  function draw() {
    if (!isReady || isLost || size.width === 0 || size.height === 0) return;
    const { longitude, distance } = view;
    camera.position
      .set(...directionOf({ latitude: cameraLatitude(view), longitude }))
      .multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
    groupMarkers();
    markers.place(view, size, { chosen, hovered });
    renderer.render(scene, camera);
    reportZoom();
    stats.frames++;
  }

  /** Moves everything on by the time that passed; false once nothing moves any more. */
  function advance(elapsed: number): boolean {
    if (motion.type === "glide") {
      const { move, velocity } = glide(motion.velocity, elapsed);
      view = drag(view, move, size);
      motion = isResting(velocity) ? { type: "none" } : { type: "glide", velocity };
    } else if (motion.type === "flight") {
      const { from, to } = motion;
      const passed = motion.elapsed + elapsed;
      const progress = reducedMotion ? 1 : passed / flightTime(from, to);
      view = flight(from, to, progress);
      motion = progress >= 1 ? { type: "none" } : { type: "flight", from, to, elapsed: passed };
    }
    return motion.type !== "none" || isDragging;
  }

  function tick(now: number) {
    frame = 0;
    const isMoving = advance(Math.min(last === null ? 0 : now - last, MAX_STEP));
    draw();
    last = isMoving ? now : null;
    if (isMoving) request();
  }

  function request() {
    if (frame || !isReady || isLost || !isOnScreen || document.hidden || isDisposed) return;
    frame = requestAnimationFrame(tick);
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = null;
  }

  // The earth

  async function loadEarth(url: string) {
    const loader = new ImageBitmapLoader();
    // Decoded beside the main thread; a bitmap cannot be flipped later.
    loader.setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" });
    const next = new Texture(await loader.loadAsync(url));
    if (isDisposed) return next.image.close();
    next.flipY = false;
    next.colorSpace = SRGBColorSpace;
    next.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    next.needsUpdate = true;
    dropEarth();
    material.map = next;
    material.needsUpdate = true;
  }

  function dropEarth() {
    (material.map as Texture<ImageBitmap> | null)?.image.close();
    material.map?.dispose();
  }

  // Choosing

  function flyTo(target: View) {
    motion = { type: "flight", from: view, to: target, elapsed: 0 };
    last = null;
    request();
  }

  function open({ ids, center }: Group) {
    if (ids.length === 1) return onSelect(ids);
    const distance = distanceToSplit(ids, others(), view.distance, size, MARKER_GAP * rem);
    if (distance === null) onSelect(ids);
    else flyTo({ ...center, distance });
  }

  // Everything that changes the view from outside

  const stopListening = listenToGestures(canvas, {
    onPress: () => {
      motion = { type: "none" };
      canvas.style.cursor = "grabbing";
    },
    onDrag: (move) => {
      isDragging = true;
      view = drag(view, move, size);
      request();
    },
    onZoom: (factor) => {
      motion = { type: "none" };
      view = zoom(view, factor);
      request();
    },
    onRelease: (velocity) => {
      isDragging = false;
      canvas.style.cursor = "";
      if (!reducedMotion && !isResting(velocity)) motion = { type: "glide", velocity };
      request();
    },
    onTap: (point) => {
      const group = groupAt(point, groups, view, size, REACH);
      if (group) open(group);
    },
    onHover: (point) => {
      const group = point && groupAt(point, groups, view, size, REACH);
      const id = group?.ids[0] ?? null;
      canvas.style.cursor = id ? "pointer" : "";
      if (id === hovered) return;
      hovered = id;
      request();
    },
  });

  function resize() {
    size = { width: stage.clientWidth, height: stage.clientHeight };
    if (size.width === 0 || size.height === 0) return;
    rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    // Shifted up by half the stage, which puts the globe's centre on its bottom edge.
    camera.setViewOffset(size.width, size.height, 0, -size.height / 2, size.width, size.height);
    // At once: a resized canvas is empty until it is drawn again.
    draw();
  }
  const resizing = new ResizeObserver(resize);
  resizing.observe(stage);

  const watching = new IntersectionObserver(([entry]) => {
    isOnScreen = entry!.isIntersecting;
    if (isOnScreen) request();
    else pause();
  });
  watching.observe(stage);

  // iOS takes the WebGL context away while another app is in front. three.js sets itself up again
  // when it comes back; if it does not, a new globe takes over.
  function awaitContext() {
    clearTimeout(restoring);
    restoring = window.setTimeout(() => {
      if (context!.isContextLost() && !document.hidden) onLost(view);
    }, RESTORE_TIME);
  }
  const lose = () => {
    stats.losses++;
    isLost = true;
    pause();
    if (!document.hidden) awaitContext();
  };
  const restore = () => {
    clearTimeout(restoring);
    isLost = false;
    request();
  };
  canvas.addEventListener("webglcontextlost", lose);
  canvas.addEventListener("webglcontextrestored", restore);

  const wake = () => {
    if (document.hidden) return pause();
    if (context.isContextLost()) awaitContext();
    else request();
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("pageshow", wake);

  void (async () => {
    // The small earth is soon there; the large one, three times as heavy, replaces it.
    await loadEarth(earth2048);
    if (isDisposed) return;
    isReady = true;
    resize();
    onReady();
    // Without the large one the small one stays.
    await loadEarth(earth4096).catch(() => {});
    request();
  })().catch(() => {
    if (!isDisposed) onFailed();
  });

  return {
    choose: (id) => {
      chosen = id;
      const place = places.find((each) => each.id === id);
      if (place) flyTo({ ...place.coordinates, distance: view.distance });
      else request();
    },
    zoomBy: (factor) => flyTo(zoom(motion.type === "flight" ? motion.to : view, factor)),
    setReducedMotion: (reduced) => {
      reducedMotion = reduced;
    },
    dispose: () => {
      isDisposed = true;
      pause();
      clearTimeout(restoring);
      stopListening();
      resizing.disconnect();
      watching.disconnect();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pageshow", wake);
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", restore);
      markers.remove();
      dropEarth();
      material.dispose();
      earth.geometry.dispose();
      renderer.dispose();
      // Browsers allow only a few contexts at once and free them late.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
