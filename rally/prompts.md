# Twelve prompts for a game that looks real

Paste them into Claude Code one at a time, in this order. The page START HERE.html has the same prompts with copy buttons.

## First

You are working on flat-race/index.html, a small snow rally in three.js 0.185 that runs from one file. I will give you twelve prompts, one at a time. Rules for all of them:
- Add only what the prompt asks for. Keep driving, cars, road and camera as they are, unless a prompt says otherwise.
- Put every step behind a switch: one new line in the WORDS list with a name, on: true, and a set(on) function that really turns it on and off while the game runs.
- Keep earlier steps working. If two steps need passes after the 3D picture, use one EffectComposer for all of them.
- When you are done, open the page in a browser, look for errors in the console, drive for ten seconds, take a picture with the switch off and one with it on, and compare them. If I would not see the difference in one second, make it stronger.
- The folder source has the code of the finished game. Look there when you want to see how it was solved.
Read the file first and tell me in three lines how it is built.

## 1. Procedural noise

White paper becomes snow.

Add procedural noise to the ground. Write a small value noise and an fbm (4 octaves) in JavaScript, with no textures. Give the snow strip more points first: a row every 0.4 m and a point every 0.15 m within 6 m of the road, wider steps further out. Cut the snow into pieces 40 m long and draw only every 8th row of the ones far from the car, or it gets slow. Then raise the ground with the noise: drifts of about 1.5 m over 20 m in the fields, lumpy banks between 0.4 and 1 m high along both sides of the road, crumbs of 3 cm on the road. The road itself stays driveable: less than 4 cm of noise there. In the snow shader (onBeforeCompile) mix two close whites with the same noise so the ground is never one flat colour. The trees, rocks and cars must stand on the new ground, so they all use the same ground(d, s) function. Switch: move every point between the flat height and the noisy height.

## 2. Normal maps

Tire tracks, pressed in.

Add normal maps, made in code on a canvas, no downloads. One for snow (wind ripples and grains, tile 2.5 m) and one for the road (two tire tracks 1.6 m apart with a tread pattern of slanted blocks, tile 6.4 m wide and 9.6 m long). Build a height picture first, make the normals from its slopes, wrap around at the edges so no seam shows. In the snow shader read the road picture by the distance from the middle of the road and the metres along it, and the snow picture by world position. Fade from one to the other at the edge of the road. Add a rock normal map from noise for the rocks, read from three sides so it does not stretch. Give the textures anisotropy 16. The tracks must be easy to see 5 m behind the car, so make the pressed snow a little darker too.

## 3. Roughness map

Ice shines, rubber doesn't.

Add a roughness map so every surface shines in its own way. Right now everything has roughness 1. Snow: 0.8, pressed tracks: 0.5, ice patches on the road and the lake: 0.08. Make the ice patches with noise: long shapes along the road, a few every 100 m, never the whole road. Cars: paint 0.25 with clearcoat 1, rear bumper chrome (0.2, metalness 1), rear window glass (0.05), wheels rubber (0.9). Shiny things need something to reflect, so add a simple environment: a small scene with a blue to white sky, turned into scene.environment with PMREMGenerator. The test: the ice and the paint catch the light, the tires do not.

## 4. Ambient occlusion

Shade under the trees.

Add ambient occlusion with GTAOPass from three/addons, inside an EffectComposer (RenderPass, GTAOPass, OutputPass). Radius about 1.5 m, so it darkens where branches meet the snow, under the cars and between rocks. The pass cannot see the tire tracks, they are only a normal map, so darken those in the snow shader. It must fade out beyond 80 m and must not draw a grey edge around the cars against the sky. Then add a soft contact shadow under every car: in the snow shader, darken the ground by its distance to the car's body and to each of the four tires. The cars must look heavy, not glued on.

## 5. HDRI sky

The evening comes in.

Replace the plain blue background with an HDRI sky at sunset. Use a free one from Poly Haven (CC0) and load it with HDRLoader straight from its web address, because a page opened by double click may not read files next to it: https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/belfast_sunset_puresky_2k.hdr Use it twice: as scene.background, and through PMREMGenerator as scene.environment, so the evening light lands on the snow, the ice and the paint. Turn it so the sun stands ahead of the road, about 15 degrees to the right. Then turn off the white lamp from above and the soft light from everywhere, and add one warm orange DirectionalLight in the same compass direction as the sun in the picture, 10 degrees above the ground (the sun in the picture is only 2 degrees up, that is too flat for a light). Add haze: things further away take the colour of the sky, warmer near the sun. Use linear tone mapping for now and set the exposure so the snow in the shade is blue-grey and not white.

## 6. Soft shadows

The forest on the road.

Turn on soft shadows for the sun. DirectionalLight.castShadow, a 4096 shadow map, PCFShadowMap and a shadow radius of about 2. The shadow camera follows the car: 75 m to each side, 28 m up, long enough for a sun that stands 10 degrees high. Set bias and normalBias so there are no stripes on the snow and no gap under the tires. Trees, rocks and cars cast shadows, the ground receives them. Plant a loose row of trees on the sun side of the road for the first 150 m after the start, so long shadows lie across the road and the car drives through light and shade.

## 7. Planar reflection

The lake is a mirror.

Turn the frozen lake into a mirror with a planar reflection. Render the scene a second time from a camera mirrored below the ice, into a texture, with an oblique near plane so nothing under the ice shows (three/addons Reflector shows how). Read that texture in the ice material with screen coordinates. Mix it by angle: almost nothing when you look straight down, almost a full mirror far away. Break it up: thin white cracks, patches of blown snow that do not reflect, a little blur that grows with roughness. The cars have to drive over the mirror: keep the course of the road, lay the flat lake across it from 1200 to 1400 m and let the road run gently down onto the ice and up again. Only render the mirror while the lake is in the picture.

## 8. Subsurface scattering

The snow glows.

Add subsurface scattering to the snow. This is the cheap version for games, not a full simulation. In the snow shader find thin places: points that are higher than their neighbours, stored per point when you build the ground. When the sun is behind such a crest, add warm light coming through it: sun colour x thickness x (how much we look into the sun) to the power of 3. In shaded snow add a small cold blue glow, because snow lets blue through the longest. Raise the snow banks to 1.4 m from 90 to 210 m after the start so there is something to glow. It should look like light inside the snow, not like a lamp on it.

## 9. Particles

Snow off every wheel.

Add particles: snow thrown up by every wheel. No physics list that grows. Make each flake a formula: born at a fixed time at the place where the wheel was then, thrown back and to the side, slowed by air, pulled down. Three kinds: powder clouds made of fine grains (not smoke), small bright flakes, and a few lumps. More of them when the car steers hard, fewer on ice, a burst when it hits a snow bank. Draw them as one InstancedMesh of small planes that face the camera, sorted from far to near, up to 12000. They are brighter when the sun is behind them. Every car throws snow.

## 10. Volumetric light

Headlights get a beam.

Add volumetric light. Write one pass after the 3D picture that walks from the camera to every point in 30 steps, using the depth texture, and collects light from thin fog. The fog lies low, is uneven (noise) and is thicker inside a dark forest that you plant from 220 to 420 m, close to the road on both sides. In every step add the two headlight cones of each car, and the sun where the sun's shadow map says it is not blocked, so you get shafts of light between the trees. Start each ray at a slightly different place and blur the result a little, so no bands show. Work at half size and add it to the picture. Add two SpotLights for our own car so the beams also light the snow. Keep the beams soft: you must always see the road through them, and nothing may turn white.

## 11. Motion blur

Now it feels fast.

Add real motion blur. Write one pass that uses the depth texture and the camera of the last picture: for each point find where it was on the screen one picture ago, and average 16 samples along that way. The road near the camera smears a lot, the mountains hardly move. The cars move with us, so treat them on their own: use each car's last position for points inside its box, and never let the road smear over a car. Limit the length to 8 percent of the picture. Let the camera pull back a little and open up from 50 to 55 degrees when the speed goes above 110 mph.

## 12. Color grade

A game becomes a film.

Add a color grade as the very last step. In this order: a film curve (ACES style) that rolls off the bright snow instead of cutting it, a soft glow (bloom) around very bright points only, cold blue in the shadows and a little warmth in the lights, slightly darker corners, a tiny color shift at the edges of the lens, and fine film grain that changes with every picture. Everything small: if I notice one of them on its own, it is too strong. Do the grade in linear light and convert to sRGB once, at the end. Then compare it with the flat race you started from.
