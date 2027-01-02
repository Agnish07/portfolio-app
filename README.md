# agnish

My portfolio, drawn in one brushstroke: **[agnish-bangal.vercel.app](https://agnish-bangal.vercel.app)**

[![The name agnish in one brushstroke that loops round and paints a blossom in six colours](share.png)](https://agnish-bangal.vercel.app)

One line writes my name, then runs down the whole page as you scroll. It draws a picture beside each project and picks up colour from whatever it crosses. The idea comes from 一筆書き (hitofudegaki), drawing without lifting the brush.

## Run it

There is nothing to install or build. From this folder:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## How it works

- `index.html` holds the words and the drawings. Each drawing is an ordinary SVG path.
- `brush.js` joins the name and all the drawings into one route that steers around the text, then turns that route into a ribbon of triangles. A WebGL2 shader decides where the ink pools, where the brush runs dry and which bristles carry colour.
- The line is painted onto canvas sheets laid down the page. Only the sheets near the screen hold any pixels, which keeps scrolling smooth.
- Without WebGL or JavaScript, the same drawings appear as plain lines. If a visitor asks for reduced motion, the line is simply there, with no animation.
- The page opens in light mode. The button in the header switches to dark and remembers the choice.
- Dark mode is the same drawing in gold on indigo-dyed paper, the way sutras were once copied. Every hair of the gold lies at its own angle and the light moves as you scroll or move the mouse, so it glints. Suns become moons, and the page runs from midnight at the top to dawn at the foot.
- After changing `brush.js` or `style.css`, raise the `?v=` number on their links in `index.html`, so browsers never pair a new page with an old script.

## Fonts

Zen Antique, Zen Kaku Gothic New and Yuji Syuku, cut down to the characters this page needs. They are shared under the SIL Open Font License, in [fonts/OFL.txt](fonts/OFL.txt).

## Map

The coastlines on the globe are simplified from [Natural Earth](https://www.naturalearthdata.com), which is in the public domain.
