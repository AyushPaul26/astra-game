OPTIONAL SKY LIGHTING (.hdr)

The game already makes its own sky light. To use a photographed sky instead,
put an equirectangular Radiance .hdr file here with one of these names:

  storm.hdr       Prologue, storm dusk
  gate.hdr        Chapter I, before nightfall
  gateNight.hdr   Chapter I, festival night
  fire.hdr        Chapter II, burning harbor
  market.hdr      Chapter III, flooded market
  hall.hdr        Chapter IV, moonlit customs hall
  river.hdr       Chapter V, tidal steps
  bell.hdr        Chapter VI, eclipse and the Great Bell

1024 x 512 is plenty. Then run this once from the game folder:

  node dev/pack-assets.cjs

It lists the files in assets/drop-in.js and writes a script copy beside each,
so they also work when index.html is opened by double-click. To go back,
delete the .hdr and run it again. Use only files you have the right to use.
