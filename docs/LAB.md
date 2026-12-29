# SOCIALS/LAB: visual reality engines

Seven isolated prototypes that change time, matter, space and shadow in a camera picture. Open the site with `#lab` (or the Lab button above the feed), then choose the camera or a video file.

Everything runs in the browser, on the device. No frame, landmark or mask is uploaded. No generative model is used: the only learned component is MediaPipe's pose landmarker (33 landmarks plus a person mask), which is fetched once from a CDN and then runs locally.

## Shared core (`src/lab`)

| File | Role |
| --- | --- |
| `core.ts` | Source (camera or file), tracking, frame loop, adaptive resolution, meter, snapshot and recording |
| `gl.ts` | WebGL2 helpers: programs, textures, render targets, ping-pong pairs, GPU byte accounting |
| `history.ts` | Ring buffer of past frames in one `TEXTURE_2D_ARRAY`, with a `past(uv, framesAgo)` shader helper |
| `glsl.ts` | Shared noise, signed-distance and material code, so matter looks the same in every engine |
| `codec.ts` | URL-safe serialisation for objects passed between people |
| `engines/*.ts` | One file per engine, implementing `EngineDef` |

Every frame the core hands an engine one texture: RGB is the picture, alpha is the person mask. It also passes smoothed landmarks, the time step and a `keep` object that survives the engine being rebuilt. Engines do not own the camera or the tracker, which is what lets them be combined later: each is a function from that frame to pixels.

Tracking is decoupled from rendering. When inference is slow it is run less often and the last landmarks are reused, so the picture stays fluid. If frames stay slow the core drops the working resolution (640, 480, then 320 on the long side).

## The engines

### 01 TIME//MATTER

- **Model:** output(x) = frame(x, now − d(x)). A painted map stores a per-pixel law: frozen, looping backwards, delayed, or a blend of now and then.
- **Primitives:** 90-frame GPU history, ping-pong paint map, held still frame, background plate learned from pixels the mask says are not the person.
- **Real time:** yes. One history copy and three fullscreen passes.
- **Approximated:** regions are screen-space, not attached to objects. Subject scope means the tracked person only. The plate is a running average, not motion-compensated reconstruction, so a moving camera smears it. No optical flow: interpolation is a blend of two stored frames.

### 02 MOTION DNA

- **Model:** each wrist path is a polyline in (x, y, z) with a radius per point proportional to hand speed there. The solid is the smooth union of capsules along it, ray-marched as a signed distance field.
- **Primitives:** pose landmarks with relative depth, SDF ray marching, five procedural materials that reflect and refract the live picture.
- **Real time:** yes on a GPU. Up to 40 points. A fine-render switch raises the march quality for stills.
- **Serialised:** 4 bytes per point, shared as a link. The receiver gets the movement, not a video, and sees it in their own room.
- **Approximated:** depth is the landmarker's relative z, not metric. Anchoring is to the frame or to the hips, not to a reconstructed room. Only the two hands are captured.

### 03 OTHER SIDE

- **Model:** an opening is an ellipse with a noisy rim. Inside it the second recording is sampled with an offset proportional to head position, as a window would behave.
- **Primitives:** second video texture, person mask for occlusion, colour statistics of both places read back from a 4×4 render to match exposure and tint, rim refraction and light spill.
- **Real time:** yes.
- **Approximated:** there is no depth map and no camera pose, so parallax is a single plane and the opening does not stick to a wall when the camera moves. Until a second video is loaded, the far side is this room about 1.5 s earlier, mirrored. The second place travels as a video file; there is no live link between two people.

### 04 SHADOW MEMORY

- **Model:** the floor is a plane through the feet. A shadow pixel is traced back to a point on an upright silhouette, sheared away from a light you place by dragging, and folded up the wall above a horizon line. The silhouette is the person mask from an earlier moment, or a body rebuilt from 13 recorded joints.
- **Primitives:** mask history, per-frame feet track, 2D signed-distance body, penumbra that widens with height, contact shadow.
- **Real time:** yes.
- **Serialised:** a 3 s movement is 45 frames × 13 joints × 2 bytes (1,170 bytes), shared as a link. It replays as a guest shadow next to the receiver's own.
- **Approximated:** the floor and wall line are set by sliders, not detected. The light is placed by hand, not estimated. The real shadow in the footage is not removed.

### 05 RELAY MATTER

- **Model:** the object is a sphere plus an ordered list of at most 24 operations (grow, carve, twist, ripple), each with a direction, a size, a material and an author. Shape is a pure function of that list.
- **Primitives:** SDF ray marching, spring–damper motion with three behaviours, squash along velocity.
- **Deterministic:** the same list always produces the same object, on any device. Replay applies the list one step at a time and names who did what.
- **Passing it on:** the list is the payload of a link. Opening it makes the object fly in; whatever the receiver does is appended.
- **Approximated:** there is no server, so there is one copy per link and no shared live state. Authors are the handles people typed, unverified.

### 06 NEGATIVE SPACE

- **Model:** between two points, a lens-shaped region whose width grows with their distance. Around a body, a field obtained by repeatedly blurring the mask outwards, which approximates distance from the silhouette.
- **Primitives:** Voronoi facets that each refract the picture differently, thin-film colour from thickness, a wave equation on a grid excited where the mask changes.
- **Real time:** yes.
- **Approximated:** one person is tracked, so "between people" is "between hands" or "around the body". Without visible fingertips the two ends are dragged by hand. No topology analysis.

### 07 REALITY PHYSICS

- **Model:** a painted law map gives each pixel a force direction and a liquid flag. A displacement field is advected along the force and relaxes at a rate set by viscosity; the picture is sampled through it. Liquid regions run a wave equation and refract.
- **Primitives:** half-float simulation target at half resolution, semi-Lagrangian advection, mask gradient as a push from moving bodies.
- **Real time:** yes. Two simulation passes and one composite.
- **Approximated:** the picture is one layer with no depth, so there is no collision with scene geometry. It is a displacement of pixels, not a particle or volume simulation.

## Measurements

Taken on the development machine, which has no GPU (WebGL through software rendering), with a 720p dance video. They are a floor, not a target.

| | Value |
| --- | --- |
| Working resolution | 480×270 to 640×360 after adaptation |
| Frame rate | 12–25 fps for the 2D engines, 3–8 fps while a ray-marched object is on screen |
| Pose inference | 220–500 ms per run, so landmarks update about 2–4 times a second here |
| GPU memory | 1–3 MB for engines without history, 44–48 MB with a 48–90 frame history |

Not yet measured: a phone, a laptop with a GPU, a live camera, and long sessions.

## Known limits across all engines

- One person is tracked. Arbitrary objects are not segmented or followed.
- No optical flow, no depth map, no camera pose, no plane detection.
- The tracker and its model load from a CDN, so the first run needs a connection.
- Sharing is a link or a file. There is no backend and no live session between people.
- Engines run one at a time. They share one frame contract, but chaining them is not built.
