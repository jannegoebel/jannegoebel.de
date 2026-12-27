import {
  type CanvasTexture,
  Group as SceneGroup,
  ImageBitmapLoader,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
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
  MIN_FACING,
  type Place,
  TARGET,
} from "../../lib/globe/groups.ts";
import { flight, flightTime, glide, isResting } from "../../lib/globe/motion.ts";
import {
  directionOf,
  drag,
  focalLength,
  MIN_DISTANCE,
  type Point,
  project,
  shortestTurn,
  type Size,
  type TextureWidth,
  textureWidthFor,
  verticalFieldOfView,
  type View,
  zoom,
} from "../../lib/globe/view.ts";
import { listenToGestures } from "./gestures.ts";
import { drawMarker, MARKER_BOX, type MarkerState } from "./markers.ts";

const EARTH = { 2048: earth2048, 4096: earth4096 };
/** Sharper than this nobody sees, but the battery feels it. */
const MAX_PIXEL_RATIO = 2;
/** A full turn in two minutes, in degrees per millisecond. */
const SPIN = 360 / 120_000;
/** After a pause the globe goes on from where it was instead of jumping. */
const MAX_STEP = 50;
/** How long the browser gets to bring a lost WebGL context back. */
const RESTORE_TIME = 1_000;
/** A finger covers more than the tip of a mouse pointer. */
const REACH = { mouse: TARGET / 2, touch: TARGET / 2 + 6 };

export interface GlobeOptions {
  places: Place[];
  view: View;
  /** Turns slowly until it is touched. */
  spin: boolean;
  /** `prefers-reduced-motion`: no spin, no glide, and flights arrive at once. */
  reducedMotion: boolean;
  /** One place, or several that stay one marker however close one comes. */
  onSelect: (ids: string[]) => void;
  onReady: () => void;
  /** The earth did not load. */
  onFailed: () => void;
  /** The WebGL context is gone for good: only a new globe helps. */
  onLost: (state: { view: View; spin: boolean }) => void;
}

/** For the page that measures the globe. */
export interface GlobeStats {
  /** Frames drawn since the start; stands still while nothing moves. */
  frames: number;
  /** Per second, over the last movement of up to 60 frames. */
  framesPerSecond: number | null;
  /** The longest of these frames, in milliseconds. */
  slowestFrame: number | null;
  /** In device pixels. */
  canvas: Size;
  texture: TextureWidth | null;
  view: View;
  /** The markers one could hit now, in CSS pixels from the canvas' corner. */
  markers: (Point & { ids: string[] })[];
  spinning: boolean;
  losses: number;
}

export interface Globe {
  /** Flies to a place and marks it; null marks nothing. */
  choose: (id: string | null) => void;
  setReducedMotion: (reduced: boolean) => void;
  stats: () => GlobeStats;
  dispose: () => void;
}

type Motion =
  | { type: "none" }
  | { type: "glide"; velocity: Point }
  | { type: "flight"; from: View; to: View; elapsed: number };

/**
 * A globe in its own canvas inside `stage`, or null without WebGL. It draws only while something
 * moves and somebody can see it.
 */
export function createGlobe(stage: HTMLElement, options: GlobeOptions): Globe | null {
  const { places, onSelect, onReady, onFailed, onLost } = options;
  const canvas = document.createElement("canvas");
  // Asked for here and not by three.js, which throws and logs an error without WebGL.
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true, depth: true });
  if (!context) return null;
  canvas.className =
    "absolute inset-0 size-full cursor-grab touch-pan-y select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]";
  canvas.ariaHidden = "true";
  stage.append(canvas);

  const renderer = new WebGLRenderer({ canvas, context });
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 10);
  const material = new MeshBasicMaterial();
  const earth = new Mesh(new SphereGeometry(1, 96, 64), material);
  const markers = new SceneGroup();
  scene.add(earth, markers);

  let { view, spin, reducedMotion } = options;
  let size: Size = { width: 0, height: 0 };
  let motion: Motion = { type: "none" };
  let pressed = false;
  let isDragging = false;
  let chosen: string | null = null;
  let hovered: string | null = null;
  let groups: Group[] = [];
  let grouping = "";
  let isReady = false;
  let isOnScreen = true;
  let isDisposed = false;
  let texture: TextureWidth | null = null;
  let requested: TextureWidth | null = null;
  const pictures = new Map<string, CanvasTexture>();

  let frame = 0;
  let last: number | null = null;
  let steps: number[] = [];
  let frames = 0;
  let losses = 0;
  let isLost = false;
  let restoring = 0;

  const pixelRatio = () => Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
  const isSpinning = () => spin && !reducedMotion && !pressed;

  // Drawing

  function pictureOf(count: number, state: MarkerState) {
    const key = `${count}-${state}-${pixelRatio()}`;
    const picture = pictures.get(key) ?? drawMarker(count, state, pixelRatio());
    pictures.set(key, picture);
    return picture;
  }

  function placeMarkers() {
    const key = [groupingStep(view.distance), size.width, size.height].join();
    if (key !== grouping) {
      grouping = key;
      groups = groupPlaces(places, view.distance, size);
      for (const sprite of markers.children as Sprite[]) sprite.material.dispose();
      markers.clear();
      for (const { center } of groups) {
        // Always on top: what lies behind the horizon is hidden below, by its angle.
        const sprite = new Sprite(
          new SpriteMaterial({ depthTest: false, transparent: true, sizeAttenuation: false }),
        );
        sprite.position.set(...directionOf(center));
        sprite.scale.setScalar(MARKER_BOX / focalLength(size));
        markers.add(sprite);
      }
    }
    groups.forEach(({ ids, center }, index) => {
      const sprite = markers.children[index] as Sprite;
      const { facing } = project(center, view, size);
      const isChosen = chosen !== null && ids.includes(chosen);
      const isHovered = hovered !== null && ids.includes(hovered);
      sprite.visible = facing >= MIN_FACING;
      sprite.material.opacity = Math.min(1, (facing - MIN_FACING) / 0.1);
      const picture = pictureOf(ids.length, isChosen ? "chosen" : isHovered ? "hover" : "idle");
      if (sprite.material.map !== picture) {
        sprite.material.map = picture;
        sprite.material.needsUpdate = true;
      }
      sprite.renderOrder = isChosen ? 1 : 0;
    });
  }

  function draw() {
    if (!isReady || isLost || size.width === 0 || size.height === 0) return;
    void loadTexture(textureWidthFor(view.distance, size, pixelRatio()));
    camera.position.set(...directionOf(view)).multiplyScalar(view.distance);
    camera.lookAt(0, 0, 0);
    placeMarkers();
    renderer.render(scene, camera);
    frames++;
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
    } else if (isSpinning()) {
      view = { ...view, longitude: shortestTurn(view.longitude - SPIN * elapsed) };
    }
    return motion.type !== "none" || isSpinning() || isDragging;
  }

  function tick(now: number) {
    frame = 0;
    const passed = last === null ? 0 : now - last;
    if (passed > 0) steps = [...steps.slice(-59), passed];
    const isMoving = advance(Math.min(passed, MAX_STEP));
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

  async function loadTexture(width: TextureWidth) {
    // Never back to the small one, and no second try: without the large one the small one stays.
    if (requested !== null && requested >= width) return;
    requested = width;
    try {
      const loader = new ImageBitmapLoader();
      // Decoded beside the main thread; a bitmap cannot be flipped later.
      loader.setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" });
      const next = new Texture(await loader.loadAsync(EARTH[width]));
      if (isDisposed || (texture !== null && texture >= width)) return;
      next.flipY = false;
      next.colorSpace = SRGBColorSpace;
      next.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      next.needsUpdate = true;
      dropTexture();
      material.map = next;
      material.needsUpdate = true;
      texture = width;
      request();
    } catch (error) {
      if (texture === null) throw error;
    }
  }

  function dropTexture() {
    (material.map as Texture<ImageBitmap> | null)?.image.close();
    material.map?.dispose();
  }

  // Choosing

  function flyTo(target: View) {
    motion = { type: "flight", from: view, to: target, elapsed: 0 };
    spin = false;
    last = null;
    steps = [];
    request();
  }

  function choose(id: string | null) {
    chosen = id;
    const place = places.find((each) => each.id === id);
    if (!place) return request();
    // Close enough to stand alone; where that is impossible, as close as it gets.
    const distance = distanceToSplit([place.id], places, view.distance, size) ?? MIN_DISTANCE;
    flyTo({ ...place.coordinates, distance });
  }

  function open({ ids, center }: Group) {
    if (ids.length === 1) return onSelect(ids);
    const distance = distanceToSplit(ids, places, view.distance, size);
    flyTo({ ...center, distance: distance ?? MIN_DISTANCE });
    if (distance === null) onSelect(ids);
  }

  // Everything that changes the view from outside

  const stopListening = listenToGestures(canvas, {
    onPress: () => {
      pressed = true;
      motion = { type: "none" };
      canvas.style.cursor = "grabbing";
    },
    onDrag: (move) => {
      spin = false;
      isDragging = true;
      view = drag(view, move, size);
      request();
    },
    onZoom: (factor) => {
      spin = false;
      motion = { type: "none" };
      view = zoom(view, factor);
      request();
    },
    onTap: (point, touch) => {
      release();
      const group = groupAt(point, groups, view, size, touch ? REACH.touch : REACH.mouse);
      if (group) open(group);
      else request();
    },
    onThrow: (velocity) => {
      release();
      if (!reducedMotion && !isResting(velocity)) motion = { type: "glide", velocity };
      request();
    },
    onCancel: () => {
      release();
      request();
    },
    onHover: (point) => {
      const group = point && groupAt(point, groups, view, size, REACH.mouse);
      const id = group?.ids[0] ?? null;
      canvas.style.cursor = id ? "pointer" : "";
      if (id === hovered) return;
      hovered = id;
      request();
    },
  });

  function release() {
    pressed = false;
    isDragging = false;
    canvas.style.cursor = "";
  }

  const resizing = new ResizeObserver(() => {
    size = { width: stage.clientWidth, height: stage.clientHeight };
    if (size.width === 0 || size.height === 0) return;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(size.width, size.height, false);
    camera.fov = verticalFieldOfView(size);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    // At once: a resized canvas is empty until it is drawn again.
    draw();
  });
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
      if (context!.isContextLost() && !document.hidden) onLost({ view, spin });
    }, RESTORE_TIME);
  }
  const lose = () => {
    losses++;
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
    size = { width: stage.clientWidth, height: stage.clientHeight };
    // The number inside a marker is drawn once, so its font has to be there.
    const font = document.fonts.load(
      `700 14px ${getComputedStyle(document.documentElement).getPropertyValue("--font-mono")}`,
    );
    await Promise.all([
      loadTexture(textureWidthFor(view.distance, size, pixelRatio())),
      font.catch(() => []),
    ]);
    if (isDisposed) return;
    isReady = true;
    draw();
    onReady();
    request();
  })().catch(() => {
    if (!isDisposed) onFailed();
  });

  return {
    choose,
    setReducedMotion: (reduced) => {
      reducedMotion = reduced;
      request();
    },
    stats: () => {
      const average = steps.reduce((sum, step) => sum + step, 0) / steps.length;
      return {
        frames,
        framesPerSecond: steps.length > 0 ? 1000 / average : null,
        slowestFrame: steps.length > 0 ? Math.max(...steps) : null,
        canvas: { width: canvas.width, height: canvas.height },
        texture,
        view,
        markers: groups.flatMap(({ ids, center }) => {
          const { x, y, facing } = project(center, view, size);
          return facing < MIN_FACING ? [] : [{ ids, x, y }];
        }),
        spinning: isSpinning(),
        losses,
      };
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
      for (const sprite of markers.children as Sprite[]) sprite.material.dispose();
      for (const picture of pictures.values()) picture.dispose();
      dropTexture();
      material.dispose();
      earth.geometry.dispose();
      renderer.dispose();
      // Browsers allow only a few contexts at once and free them late.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
