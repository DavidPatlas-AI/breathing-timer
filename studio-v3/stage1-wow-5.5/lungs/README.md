# lungs.glb

Optional. If this file is named `lungs.glb` and sits in this folder, the page loads it from the same origin.

The page refuses the model when the glTF JSON contains an `http://`, `https://`, or protocol-relative URL. In that case the procedural lungs stay on screen. Nothing in the model is fetched from another server.
