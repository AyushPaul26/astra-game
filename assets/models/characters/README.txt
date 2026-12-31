OPTIONAL SCULPTED CHARACTERS (.glb)

The game already builds its own characters. To use a sculpted one instead, put a
.glb file with a Mixamo skeleton here, under one of these names:

  arun.glb  mira.glb  nao.glb  tomoe.glb  kurogane.glb
  aunt.glb  child.glb  deckhand.glb
  shade.glb  archer.glb  ward.glb  runner.glb  paper.glb      (enemies)

Plain and Draco-compressed files both work. Under 40000 triangles and 1024 px
textures keep Medium and High smooth. The character should face forward in a T-pose,
as Mixamo exports it. Size does not matter: it is scaled to fit.

Animations are optional. Clips inside the file are used when their names contain:
  idle, ready, walk, run, strafe left, strafe right, back, jump, dodge, guard,
  attack, heavy, hit, death, aim, talk, sit
A clip can also be its own file: arun@run.glb for one character, all@walk.glb for all.

Then run this once from the game folder:

  node dev/pack-assets.cjs

It lists the files in assets/drop-in.js and writes a script copy beside each, so
they also work when index.html is opened by double-click. To go back, delete the
.glb and run it again. A file that cannot be used is skipped, and the built-in
character stays. Reach, hit timing and saves never change, because an imported body
follows the built-in skeleton. Its weapon hand always stays on the built-in weapon.

Kurogane's body is broader than a normal Mixamo figure, so a sculpted one may need
wide proportions to match his club. Use only files you have the right to use.
