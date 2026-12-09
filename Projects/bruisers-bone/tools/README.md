# How the rooms are made

Every room in Bruiser's Bone Hunt is a Blender 5.2 Cycles render. None of this runs in the browser; it is the source the page's images came from.

- `blender/lib.py`: scene helpers and `render()`. One render writes `with.png` plus a cryptomatte mask per tagged prop (`masks/<key>.png`). A prop tagged `overlay=True` (squirrels, the ladle) is then hidden and only a box around it is re-rendered (`bg_<key>.png`), so the background can show the room without it.
- `blender/kit.py`: school furniture built from primitives (doors, lockers, the boiler, the trophy case, food, instruments).
- `blender/rooms/<room>.py`: one script per room. `--preview` renders at half size, 24 samples, into `renders/<room>_preview/`.
- `blender/key.py`: an early colour-key cut-out, kept for reference. The people and squirrels were cut out with `scripts/cut_rembg.py` (rembg, BiRefNet models) instead.
- `scripts/publish.py`: turns `final/<room>/` into `img/rooms/<room>.webp`, `img/props/<room>-<key>.webp` and `art.js` (each prop's box in percent of the frame).
- `gen_textures.py`: every sign, poster, label and the tile/ceiling textures (PIL).
- `fetch_ph.py`: downloads the Poly Haven (CC0) models, textures and HDRIs the room scripts name.
- `render_queue.sh`: final renders at 1920x1080, one at a time.
- `PHOTO-SOURCES.md`: where every stand-in photo came from and its license.

The scripts expect this folder layout around them: `ph/` (Poly Haven downloads), `people/raw/` and `people/cut/` (photos), `textures/` (output of `gen_textures.py`), `renders/` and `final/`. None of those are committed: the downloads are large and can be fetched again from the sources listed.

Rebuild one room: `python3 gen_textures.py && blender -b --factory-startup -t 7 --python blender/rooms/gym.py`, copy `renders/gym/` to `final/gym/`, then `python3 scripts/publish.py <path to Projects/bruisers-bone> gym` and `node test/art.mjs` from the project.
