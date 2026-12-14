// HUD widget: Airspace. Exact artwork, live aircraft, fixed position (right column, under Global Grid). Do not edit.
// Usage:  import { startAirspace } from './airspace.js'
//         const air = startAirspace({ api: 'http://127.0.0.1:8787' });   // later: air.destroy()
// Needs hud-backend.mjs (route /v1/hud/air). Aircraft data by adsb.fi (personal non-commercial use).

const ART = {"airspace": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 440 264\" width=\"100%\" height=\"100%\" style=\"display:block;overflow:visible;filter:drop-shadow(0 0 5px rgba(255,255,255,0.28));\" aria-label=\"airA widget\" role=\"img\" data-widget=\"05-airspace\"><defs><pattern id=\"airAdots\" width=\"9\" height=\"9\" patternUnits=\"userSpaceOnUse\"><circle cx=\"1.2\" cy=\"1.2\" r=\"0.65\" fill=\"#333333\"/></pattern><pattern id=\"airAhaz\" width=\"9\" height=\"9\" patternUnits=\"userSpaceOnUse\" patternTransform=\"rotate(45)\"><rect width=\"4.5\" height=\"9\" fill=\"#ffffff\"/></pattern></defs><path data-frame=\"1\" d=\"M20 22 L292 22 L306 30 L420 30 L434 44 L434 150 L424 160 L424 188 L434 198 L434 234 L418 250 L300 250 L288 241 L152 241 L140 250 L22 250 L6 234 L6 154 L15 145 L15 111 L6 102 L6 36 Z\" fill=\"#000000\" stroke=\"#ffffff\" stroke-width=\"1.4\"/><path d=\"M21.86 26.5 L290.8 26.5 L304.8 34.5 L418.14 34.5 L429.5 45.86 L429.5 148.14 L419.5 158.14 L419.5 189.86 L429.5 199.86 L429.5 232.14 L416.14 245.5 L301.5 245.5 L289.5 236.5 L150.5 236.5 L138.5 245.5 L23.86 245.5 L10.5 232.14 L10.5 155.86 L19.5 146.86 L19.5 109.14 L10.5 100.14 L10.5 37.86 Z\" fill=\"url(#airAdots)\" stroke=\"#8a8a8a\" stroke-width=\"0.8\"/><path d=\"M14 2 L156 2 L171 14 L218 14 L232 28 L25 28 L14 20 Z\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><text x=\"25\" y=\"20\" font-family=\"'Orbitron', sans-serif\" font-size=\"14.5\" fill=\"#000000\" text-anchor=\"start\" letter-spacing=\"3.2\" font-weight=\"800\">AIRSPACE</text><line x1=\"25\" y1=\"24.5\" x2=\"140\" y2=\"24.5\" stroke=\"#777777\" stroke-width=\"1\"/><line x1=\"180\" y1=\"11\" x2=\"186\" y2=\"3\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"188\" y1=\"11\" x2=\"194\" y2=\"3\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"196\" y1=\"11\" x2=\"202\" y2=\"3\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"204\" y1=\"11\" x2=\"210\" y2=\"3\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"212\" y1=\"11\" x2=\"218\" y2=\"3\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"182\" y1=\"20\" x2=\"214\" y2=\"20\" stroke=\"#777777\" stroke-width=\"1\"/><line x1=\"182\" y1=\"24\" x2=\"189\" y2=\"24\" stroke=\"#000000\" stroke-width=\"2.2\"/><line x1=\"192\" y1=\"24\" x2=\"199\" y2=\"24\" stroke=\"#000000\" stroke-width=\"2.2\"/><line x1=\"202\" y1=\"24\" x2=\"209\" y2=\"24\" stroke=\"#000000\" stroke-width=\"2.2\"/><path d=\"M72 128 L244 128 L292 196 L24 196 Z\" fill=\"#070707\" stroke=\"#ffffff\" stroke-width=\"1\"/><line x1=\"57.5\" y1=\"196\" x2=\"93.5\" y2=\"128\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"30\" y1=\"187.5\" x2=\"286\" y2=\"187.5\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"91\" y1=\"196\" x2=\"115\" y2=\"128\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"36\" y1=\"179\" x2=\"280\" y2=\"179\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"124.5\" y1=\"196\" x2=\"136.5\" y2=\"128\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"42\" y1=\"170.5\" x2=\"274\" y2=\"170.5\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"158\" y1=\"196\" x2=\"158\" y2=\"128\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"48\" y1=\"162\" x2=\"268\" y2=\"162\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"191.5\" y1=\"196\" x2=\"179.5\" y2=\"128\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"54\" y1=\"153.5\" x2=\"262\" y2=\"153.5\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"225\" y1=\"196\" x2=\"201\" y2=\"128\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"60\" y1=\"145\" x2=\"256\" y2=\"145\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"258.5\" y1=\"196\" x2=\"222.5\" y2=\"128\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><line x1=\"66\" y1=\"136.5\" x2=\"250\" y2=\"136.5\" stroke=\"#2c2c2c\" stroke-width=\"0.7\"/><path d=\"M158 150.78 L163.27 150.92 L168.45 151.33 L173.42 152 L178.09 152.92 L182.36 154.07 L186.12 155.41 L189.29 156.91 L191.76 158.53 L193.45 160.24 L194.3 162 L194.26 163.76 L193.29 165.47 L191.4 167.09 L188.61 168.59 L184.97 169.93 L180.58 171.08 L175.54 172 L169.99 172.67 L164.08 173.08 L158 173.22 L151.92 173.08 L146.01 172.67 L140.46 172 L135.42 171.08 L131.03 169.93 L127.39 168.59 L124.6 167.09 L122.71 165.47 L121.74 163.76 L121.7 162 L122.55 160.24 L124.24 158.53 L126.71 156.91 L129.88 155.41 L133.64 154.07 L137.91 152.92 L142.58 152 L147.55 151.33 L152.73 150.92 Z\" fill=\"none\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" stroke-dasharray=\"3 2.5\"/><path d=\"M158 139.56 L167.74 139.84 L177.36 140.66 L186.73 142.01 L195.7 143.85 L204.11 146.13 L211.76 148.81 L218.46 151.81 L223.97 155.07 L228.09 158.49 L230.6 162 L231.32 165.51 L230.12 168.93 L226.92 172.19 L221.71 175.19 L214.56 177.87 L205.64 180.15 L195.19 181.99 L183.51 183.34 L170.97 184.16 L158 184.44 L145.03 184.16 L132.49 183.34 L120.81 181.99 L110.36 180.15 L101.44 177.87 L94.29 175.19 L89.08 172.19 L85.88 168.93 L84.68 165.51 L85.4 162 L87.91 158.49 L92.03 155.07 L97.54 151.81 L104.24 148.81 L111.89 146.13 L120.3 143.85 L129.27 142.01 L138.64 140.66 L148.26 139.84 Z\" fill=\"none\" stroke=\"#5a5a5a\" stroke-width=\"0.8\" stroke-dasharray=\"3 2.5\"/><path d=\"M158 129.36 L171.1 129.76 L184.13 130.96 L196.99 132.92 L209.55 135.59 L221.61 138.92 L232.91 142.81 L243.14 147.18 L251.93 151.91 L258.88 156.89 L263.6 162 L265.72 167.11 L264.93 172.09 L261.04 176.82 L253.95 181.19 L243.73 185.08 L230.59 188.41 L214.89 191.08 L197.13 193.04 L177.94 194.24 L158 194.64 L138.06 194.24 L118.87 193.04 L101.11 191.08 L85.41 188.41 L72.27 185.08 L62.05 181.19 L54.96 176.82 L51.07 172.09 L50.28 167.11 L52.4 162 L57.12 156.89 L64.07 151.91 L72.86 147.18 L83.09 142.81 L94.39 138.92 L106.45 135.59 L119.01 132.92 L131.87 130.96 L144.9 129.76 Z\" fill=\"none\" stroke=\"#5a5a5a\" stroke-width=\"0.8\" stroke-dasharray=\"3 2.5\"/><line x1=\"24\" y1=\"196\" x2=\"24\" y2=\"201\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><line x1=\"30.7\" y1=\"196\" x2=\"30.7\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"37.4\" y1=\"196\" x2=\"37.4\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"44.1\" y1=\"196\" x2=\"44.1\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"50.8\" y1=\"196\" x2=\"50.8\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"57.5\" y1=\"196\" x2=\"57.5\" y2=\"201\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><line x1=\"64.2\" y1=\"196\" x2=\"64.2\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"70.9\" y1=\"196\" x2=\"70.9\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"77.6\" y1=\"196\" x2=\"77.6\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"84.3\" y1=\"196\" x2=\"84.3\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"91\" y1=\"196\" x2=\"91\" y2=\"201\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><line x1=\"97.7\" y1=\"196\" x2=\"97.7\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"104.4\" y1=\"196\" x2=\"104.4\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"111.1\" y1=\"196\" x2=\"111.1\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"117.8\" y1=\"196\" x2=\"117.8\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"124.5\" y1=\"196\" x2=\"124.5\" y2=\"201\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><line x1=\"131.2\" y1=\"196\" x2=\"131.2\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"137.9\" y1=\"196\" x2=\"137.9\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"144.6\" y1=\"196\" x2=\"144.6\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"151.3\" y1=\"196\" x2=\"151.3\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"158\" y1=\"196\" x2=\"158\" y2=\"201\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><line x1=\"164.7\" y1=\"196\" x2=\"164.7\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"171.4\" y1=\"196\" x2=\"171.4\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"178.1\" y1=\"196\" x2=\"178.1\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"184.8\" y1=\"196\" x2=\"184.8\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"191.5\" y1=\"196\" x2=\"191.5\" y2=\"201\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><line x1=\"198.2\" y1=\"196\" x2=\"198.2\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"204.9\" y1=\"196\" x2=\"204.9\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"211.6\" y1=\"196\" x2=\"211.6\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"218.3\" y1=\"196\" x2=\"218.3\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"225\" y1=\"196\" x2=\"225\" y2=\"201\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><line x1=\"231.7\" y1=\"196\" x2=\"231.7\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"238.4\" y1=\"196\" x2=\"238.4\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"245.1\" y1=\"196\" x2=\"245.1\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"251.8\" y1=\"196\" x2=\"251.8\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"258.5\" y1=\"196\" x2=\"258.5\" y2=\"201\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><line x1=\"265.2\" y1=\"196\" x2=\"265.2\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"271.9\" y1=\"196\" x2=\"271.9\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"278.6\" y1=\"196\" x2=\"278.6\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"285.3\" y1=\"196\" x2=\"285.3\" y2=\"198.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\"/><line x1=\"292\" y1=\"196\" x2=\"292\" y2=\"201\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><line x1=\"72\" y1=\"128\" x2=\"72\" y2=\"62\" stroke=\"#8a8a8a\" stroke-width=\"0.9\"/><line x1=\"24\" y1=\"196\" x2=\"24\" y2=\"178.4\" stroke=\"#8a8a8a\" stroke-width=\"0.9\"/><line x1=\"69\" y1=\"119.75\" x2=\"75\" y2=\"119.75\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"69\" y1=\"111.5\" x2=\"75\" y2=\"111.5\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"69\" y1=\"103.25\" x2=\"75\" y2=\"103.25\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"69\" y1=\"95\" x2=\"75\" y2=\"95\" stroke=\"#ffffff\" stroke-width=\"0.9\"/><line x1=\"69\" y1=\"86.75\" x2=\"75\" y2=\"86.75\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"69\" y1=\"78.5\" x2=\"75\" y2=\"78.5\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"69\" y1=\"70.25\" x2=\"75\" y2=\"70.25\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"69\" y1=\"62\" x2=\"75\" y2=\"62\" stroke=\"#ffffff\" stroke-width=\"0.9\"/><line x1=\"244\" y1=\"128\" x2=\"244\" y2=\"62\" stroke=\"#8a8a8a\" stroke-width=\"0.9\"/><line x1=\"292\" y1=\"196\" x2=\"292\" y2=\"178.4\" stroke=\"#8a8a8a\" stroke-width=\"0.9\"/><line x1=\"241\" y1=\"119.75\" x2=\"247\" y2=\"119.75\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"241\" y1=\"111.5\" x2=\"247\" y2=\"111.5\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"241\" y1=\"103.25\" x2=\"247\" y2=\"103.25\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"241\" y1=\"95\" x2=\"247\" y2=\"95\" stroke=\"#ffffff\" stroke-width=\"0.9\"/><line x1=\"241\" y1=\"86.75\" x2=\"247\" y2=\"86.75\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"241\" y1=\"78.5\" x2=\"247\" y2=\"78.5\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"241\" y1=\"70.25\" x2=\"247\" y2=\"70.25\" stroke=\"#a8a8a8\" stroke-width=\"0.9\"/><line x1=\"241\" y1=\"62\" x2=\"247\" y2=\"62\" stroke=\"#ffffff\" stroke-width=\"0.9\"/><line x1=\"72\" y1=\"62\" x2=\"244\" y2=\"62\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" stroke-dasharray=\"2 3\"/><text x=\"65\" y=\"65\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#a8a8a8\" text-anchor=\"end\" letter-spacing=\"0.6\" font-weight=\"400\">FL400</text><rect x=\"152\" y=\"122\" width=\"12\" height=\"12\" fill=\"#000000\" stroke=\"#8d8d8d\" stroke-width=\"0.8\"/><text x=\"158\" y=\"131\" font-family=\"'Orbitron', sans-serif\" font-size=\"7.6\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"0\" font-weight=\"700\">N</text><rect x=\"33\" y=\"156\" width=\"12\" height=\"12\" fill=\"#000000\" stroke=\"#8d8d8d\" stroke-width=\"0.8\"/><text x=\"39\" y=\"165\" font-family=\"'Orbitron', sans-serif\" font-size=\"7.6\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"0\" font-weight=\"700\">W</text><rect x=\"271\" y=\"156\" width=\"12\" height=\"12\" fill=\"#000000\" stroke=\"#8d8d8d\" stroke-width=\"0.8\"/><text x=\"277\" y=\"165\" font-family=\"'Orbitron', sans-serif\" font-size=\"7.6\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"0\" font-weight=\"700\">E</text><rect x=\"152\" y=\"190\" width=\"12\" height=\"12\" fill=\"#000000\" stroke=\"#8d8d8d\" stroke-width=\"0.8\"/><text x=\"158\" y=\"199\" font-family=\"'Orbitron', sans-serif\" font-size=\"7.6\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"0\" font-weight=\"700\">S</text><ellipse cx=\"158.0\" cy=\"162.0\" rx=\"9\" ry=\"3.6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"0.9\" opacity=\"1\"/><ellipse cx=\"158.0\" cy=\"162.0\" rx=\"17\" ry=\"6.800000000000001\" fill=\"none\" stroke=\"#fff\" stroke-width=\"0.9\" opacity=\"0.5\"/><path d=\"M158 157 L163 162 L158 167 L153 162 Z\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"145\" y=\"170\" width=\"26\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><text x=\"158\" y=\"178.5\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\">YOU</text><line x1=\"158\" y1=\"162\" x2=\"171.58\" y2=\"96.39\" stroke=\"#ffffff\" stroke-width=\"1.1\" stroke-dasharray=\"1 3\" stroke-linecap=\"round\" data-sample=\"aircraft\"/><line x1=\"125.66\" y1=\"125.32\" x2=\"125.66\" y2=\"140.92\" stroke=\"#9a9a9a\" stroke-width=\"0.9\" stroke-dasharray=\"3 2\" data-sample=\"aircraft\"/><ellipse cx=\"125.7\" cy=\"140.9\" rx=\"6\" ry=\"2.4\" fill=\"#ffffff\" fill-opacity=\"0.18\" stroke=\"#fff\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"123.16\" y1=\"135.77\" x2=\"128.16\" y2=\"135.77\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"123.16\" y1=\"130.62\" x2=\"128.16\" y2=\"130.62\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"123.16\" y1=\"125.47\" x2=\"128.16\" y2=\"125.47\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><circle cx=\"123.21\" cy=\"119.22\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.69\" data-sample=\"aircraft\"/><circle cx=\"120.81\" cy=\"118.12\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.58\" data-sample=\"aircraft\"/><circle cx=\"118.46\" cy=\"117.02\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.47\" data-sample=\"aircraft\"/><circle cx=\"116.16\" cy=\"115.92\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.36\" data-sample=\"aircraft\"/><circle cx=\"113.91\" cy=\"114.82\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.25\" data-sample=\"aircraft\"/><circle cx=\"111.7\" cy=\"113.72\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.14\" data-sample=\"aircraft\"/><path d=\"M0 -8 L6 6 L0 2.5 L-6 6 Z\" fill=\"#ffffff\" stroke=\"#000\" stroke-width=\"0.8\" transform=\"translate(125.7 120.3) rotate(114)\" data-sample=\"aircraft\"/><rect x=\"85.66\" y=\"116.32\" width=\"34\" height=\"19\" fill=\"#000000\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.85\" data-sample=\"aircraft\"/><text x=\"87.66\" y=\"124.32\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"plane-0-callsign\" data-max-w=\"44\">VTI88</text><text x=\"87.66\" y=\"133.32\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"plane-0-level\" data-max-w=\"36\">FL120</text><line x1=\"215.65\" y1=\"99.02\" x2=\"215.65\" y2=\"142.28\" stroke=\"#9a9a9a\" stroke-width=\"0.9\" stroke-dasharray=\"3 2\" data-sample=\"aircraft\"/><ellipse cx=\"215.6\" cy=\"142.3\" rx=\"6\" ry=\"2.4\" fill=\"#ffffff\" fill-opacity=\"0.18\" stroke=\"#fff\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"213.15\" y1=\"130.22\" x2=\"218.15\" y2=\"130.22\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"213.15\" y1=\"118.15\" x2=\"218.15\" y2=\"118.15\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"213.15\" y1=\"106.09\" x2=\"218.15\" y2=\"106.09\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><circle cx=\"215.75\" cy=\"92.73\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.69\" data-sample=\"aircraft\"/><circle cx=\"215.84\" cy=\"91.44\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.58\" data-sample=\"aircraft\"/><circle cx=\"215.91\" cy=\"90.15\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.47\" data-sample=\"aircraft\"/><circle cx=\"215.97\" cy=\"88.86\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.36\" data-sample=\"aircraft\"/><circle cx=\"216\" cy=\"87.57\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.25\" data-sample=\"aircraft\"/><circle cx=\"216.02\" cy=\"86.28\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.14\" data-sample=\"aircraft\"/><path d=\"M0 -8 L6 6 L0 2.5 L-6 6 Z\" fill=\"#ffffff\" stroke=\"#000\" stroke-width=\"0.8\" transform=\"translate(215.6 94.0) rotate(-175)\" data-sample=\"aircraft\"/><rect x=\"222.65\" y=\"72.02\" width=\"34\" height=\"19\" fill=\"#000000\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.85\" data-sample=\"aircraft\"/><text x=\"224.65\" y=\"80.02\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"plane-1-callsign\" data-max-w=\"44\">QTR4</text><text x=\"224.65\" y=\"89.02\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"plane-1-level\" data-max-w=\"36\">FL280</text><line x1=\"171.58\" y1=\"101.39\" x2=\"171.58\" y2=\"157.68\" stroke=\"#ffffff\" stroke-width=\"0.9\" stroke-dasharray=\"3 2\" data-sample=\"aircraft\"/><ellipse cx=\"171.6\" cy=\"157.7\" rx=\"6\" ry=\"2.4\" fill=\"#ffffff\" fill-opacity=\"0.18\" stroke=\"#fff\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"169.08\" y1=\"142.36\" x2=\"174.08\" y2=\"142.36\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"169.08\" y1=\"127.03\" x2=\"174.08\" y2=\"127.03\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"169.08\" y1=\"111.71\" x2=\"174.08\" y2=\"111.71\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><circle cx=\"176.04\" cy=\"95.96\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.69\" data-sample=\"aircraft\"/><circle cx=\"180.47\" cy=\"95.52\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.58\" data-sample=\"aircraft\"/><circle cx=\"184.87\" cy=\"95.09\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.47\" data-sample=\"aircraft\"/><circle cx=\"189.24\" cy=\"94.66\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.36\" data-sample=\"aircraft\"/><circle cx=\"193.57\" cy=\"94.23\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.25\" data-sample=\"aircraft\"/><circle cx=\"197.87\" cy=\"93.8\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.14\" data-sample=\"aircraft\"/><path d=\"M0 -8 L6 6 L0 2.5 L-6 6 Z\" fill=\"#ffffff\" stroke=\"#000\" stroke-width=\"0.8\" transform=\"translate(171.6 96.4) rotate(-95)\" data-sample=\"aircraft\"/><path d=\"M159.58290399999998 90.38764999999998 v-6 h6 M177.58290399999998 84.38764999999998 h6 v6 M183.58290399999998 102.38764999999998 v6 h-6 M165.58290399999998 108.38764999999998 h-6 v-6\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"1.4\" data-sample=\"aircraft\"/><rect x=\"146.58\" y=\"67.39\" width=\"50\" height=\"13\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"aircraft\"/><text x=\"171.58\" y=\"76.89\" font-family=\"'Orbitron', sans-serif\" font-size=\"7.8\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"0.8\" font-weight=\"700\" data-bind=\"plane-2-callsign\" data-max-w=\"44\">AIC302</text><line x1=\"79.86\" y1=\"111\" x2=\"79.86\" y2=\"173.9\" stroke=\"#9a9a9a\" stroke-width=\"0.9\" stroke-dasharray=\"3 2\" data-sample=\"aircraft\"/><ellipse cx=\"79.9\" cy=\"173.9\" rx=\"6\" ry=\"2.4\" fill=\"#ffffff\" fill-opacity=\"0.18\" stroke=\"#fff\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"77.36\" y1=\"156.92\" x2=\"82.36\" y2=\"156.92\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"77.36\" y1=\"139.95\" x2=\"82.36\" y2=\"139.95\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"77.36\" y1=\"122.97\" x2=\"82.36\" y2=\"122.97\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><circle cx=\"74.61\" cy=\"105.89\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.69\" data-sample=\"aircraft\"/><circle cx=\"69.38\" cy=\"105.78\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.58\" data-sample=\"aircraft\"/><circle cx=\"64.16\" cy=\"105.67\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.47\" data-sample=\"aircraft\"/><circle cx=\"58.94\" cy=\"105.56\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.36\" data-sample=\"aircraft\"/><circle cx=\"53.73\" cy=\"105.45\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.25\" data-sample=\"aircraft\"/><circle cx=\"48.53\" cy=\"105.34\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.14\" data-sample=\"aircraft\"/><path d=\"M0 -8 L6 6 L0 2.5 L-6 6 Z\" fill=\"#ffffff\" stroke=\"#000\" stroke-width=\"0.8\" transform=\"translate(79.9 106.0) rotate(91)\" data-sample=\"aircraft\"/><rect x=\"36.86\" y=\"84\" width=\"34\" height=\"19\" fill=\"#000000\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.85\" data-sample=\"aircraft\"/><text x=\"38.86\" y=\"92\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"plane-3-callsign\" data-max-w=\"44\">UAE511</text><text x=\"38.86\" y=\"101\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"plane-2-level\" data-max-w=\"36\">FL360</text><line x1=\"232.45\" y1=\"150.9\" x2=\"232.45\" y2=\"176.28\" stroke=\"#9a9a9a\" stroke-width=\"0.9\" stroke-dasharray=\"3 2\" data-sample=\"aircraft\"/><ellipse cx=\"232.4\" cy=\"176.3\" rx=\"6\" ry=\"2.4\" fill=\"#ffffff\" fill-opacity=\"0.18\" stroke=\"#fff\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"229.95\" y1=\"168.69\" x2=\"234.95\" y2=\"168.69\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"229.95\" y1=\"161.09\" x2=\"234.95\" y2=\"161.09\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><line x1=\"229.95\" y1=\"153.5\" x2=\"234.95\" y2=\"153.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"aircraft\"/><circle cx=\"231.22\" cy=\"147.22\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.69\" data-sample=\"aircraft\"/><circle cx=\"229.95\" cy=\"148.54\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.58\" data-sample=\"aircraft\"/><circle cx=\"228.65\" cy=\"149.86\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.47\" data-sample=\"aircraft\"/><circle cx=\"227.32\" cy=\"151.18\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.36\" data-sample=\"aircraft\"/><circle cx=\"225.96\" cy=\"152.5\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.25\" data-sample=\"aircraft\"/><circle cx=\"224.57\" cy=\"153.82\" r=\"1.3\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.14\" data-sample=\"aircraft\"/><path d=\"M0 -8 L6 6 L0 2.5 L-6 6 Z\" fill=\"#ffffff\" stroke=\"#000\" stroke-width=\"0.8\" transform=\"translate(232.4 145.9) rotate(42)\" data-sample=\"aircraft\"/><rect x=\"239.45\" y=\"123.9\" width=\"34\" height=\"19\" fill=\"#000000\" stroke=\"none\" stroke-width=\"0\" opacity=\"0.85\" data-sample=\"aircraft\"/><text x=\"241.45\" y=\"131.9\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"plane-4-callsign\" data-max-w=\"44\">IGO6E</text><text x=\"241.45\" y=\"140.9\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"plane-3-level\" data-max-w=\"36\">FL160</text><circle cx=\"19\" cy=\"41\" r=\"2.6\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"0.9\"/><text x=\"26\" y=\"44\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\">VOLUME 100 KM</text><path d=\"M306 45.5 L315 38 L417 38 L426 45.5 L417 53 L315 53 Z\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><text x=\"320\" y=\"48.38\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#000000\" text-anchor=\"start\" letter-spacing=\"1.6\" font-weight=\"700\">TARGET LOCK</text><text x=\"307\" y=\"73\" font-family=\"'Orbitron', sans-serif\" font-size=\"16\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"1.4\" font-weight=\"700\" data-bind=\"target-callsign\" data-max-w=\"114\">AIC302</text><text x=\"308\" y=\"85\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"target-type-reg\" data-max-w=\"112\">A20N \u00b7 VT-XXX</text><path d=\"M306 91 L415 91 L424 100 L424 119 L315 119 L306 110 Z\" fill=\"#050505\" stroke=\"#8d8d8d\" stroke-width=\"0.9\"/><text x=\"313\" y=\"102\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"1.2\" font-weight=\"400\">ALTITUDE</text><text x=\"313\" y=\"114\" font-family=\"'Orbitron', sans-serif\" font-size=\"9.2\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"1.6\" font-weight=\"700\" data-bind=\"target-altitude\" data-max-w=\"106\">34,000 FT</text><path d=\"M315 122 L424 122 L424 141 L415 150 L306 150 L306 131 Z\" fill=\"#050505\" stroke=\"#8d8d8d\" stroke-width=\"0.9\"/><text x=\"313\" y=\"133\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"1.2\" font-weight=\"400\">SPEED</text><text x=\"313\" y=\"145\" font-family=\"'Orbitron', sans-serif\" font-size=\"9.2\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"1.6\" font-weight=\"700\" data-bind=\"target-speed\" data-max-w=\"106\">462 KT</text><path d=\"M306 153 L415 153 L424 162 L424 181 L315 181 L306 172 Z\" fill=\"#050505\" stroke=\"#8d8d8d\" stroke-width=\"0.9\"/><text x=\"313\" y=\"164\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"1.2\" font-weight=\"400\">RANGE</text><text x=\"313\" y=\"176\" font-family=\"'Orbitron', sans-serif\" font-size=\"9.2\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"1.6\" font-weight=\"700\" data-bind=\"target-range\" data-max-w=\"106\">18 KM NE</text><text x=\"307\" y=\"195\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\">CLOSEST IN</text><text x=\"423\" y=\"196\" font-family=\"'Orbitron', sans-serif\" font-size=\"10.5\" fill=\"#ffffff\" text-anchor=\"end\" letter-spacing=\"1.6\" font-weight=\"700\" data-bind=\"closest-in\" data-max-w=\"46\">01:09</text><path d=\"M24 206 L96 206 L90 231 L18 231 Z\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-width=\"0.9\"/><text x=\"57\" y=\"217\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"0.8\" font-weight=\"700\" data-bind=\"tab-0-callsign\" data-max-w=\"62\">AIC302</text><text x=\"57\" y=\"227\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#333\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"tab-0-level\" data-max-w=\"62\">FL340</text><path d=\"M106 206 L178 206 L172 231 L100 231 Z\" fill=\"#050505\" stroke=\"#8d8d8d\" stroke-width=\"0.9\"/><text x=\"139\" y=\"217\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"0.8\" font-weight=\"700\" data-bind=\"tab-1-callsign\" data-max-w=\"62\">IGO6E</text><text x=\"139\" y=\"227\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#a8a8a8\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"tab-1-level\" data-max-w=\"62\">FL160</text><path d=\"M188 206 L260 206 L254 231 L182 231 Z\" fill=\"#050505\" stroke=\"#8d8d8d\" stroke-width=\"0.9\"/><text x=\"221\" y=\"217\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"0.8\" font-weight=\"700\" data-bind=\"tab-2-callsign\" data-max-w=\"62\">UAE511</text><text x=\"221\" y=\"227\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#a8a8a8\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"tab-2-level\" data-max-w=\"62\">FL360</text><path d=\"M270 206 L342 206 L336 231 L264 231 Z\" fill=\"#050505\" stroke=\"#8d8d8d\" stroke-width=\"0.9\"/><text x=\"303\" y=\"217\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"0.8\" font-weight=\"700\" data-bind=\"tab-3-callsign\" data-max-w=\"62\">VTI88</text><text x=\"303\" y=\"227\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#a8a8a8\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"tab-3-level\" data-max-w=\"62\">FL120</text><path d=\"M352 206 L424 206 L418 231 L346 231 Z\" fill=\"#050505\" stroke=\"#8d8d8d\" stroke-width=\"0.9\"/><text x=\"385\" y=\"217\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"0.8\" font-weight=\"700\" data-bind=\"tab-4-callsign\" data-max-w=\"62\">QTR4</text><text x=\"385\" y=\"227\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#a8a8a8\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"tab-4-level\" data-max-w=\"62\">FL280</text><rect x=\"28\" y=\"236\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"31.5\" y=\"236\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"35\" y=\"236\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"37.5\" y=\"236\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"40\" y=\"236\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"42.5\" y=\"236\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"44.4\" y=\"236\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"46.3\" y=\"236\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"49.8\" y=\"236\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"53.3\" y=\"236\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"55.2\" y=\"236\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"57.7\" y=\"236\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"59.6\" y=\"236\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"63.1\" y=\"236\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"66.6\" y=\"236\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"68.5\" y=\"236\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"72\" y=\"236\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"74.5\" y=\"236\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"76.4\" y=\"236\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"78.9\" y=\"236\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"80.8\" y=\"236\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"83.3\" y=\"236\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"85.8\" y=\"236\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"88.3\" y=\"236\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><text x=\"414\" y=\"242\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#a8a8a8\" text-anchor=\"end\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"aircraft-count\" data-max-w=\"80\">ADS-B \u00b7 05</text><line x1=\"160\" y1=\"251\" x2=\"165\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"169\" y1=\"251\" x2=\"174\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"178\" y1=\"251\" x2=\"183\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"187\" y1=\"251\" x2=\"192\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"196\" y1=\"251\" x2=\"201\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"205\" y1=\"251\" x2=\"210\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"214\" y1=\"251\" x2=\"219\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"223\" y1=\"251\" x2=\"228\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"232\" y1=\"251\" x2=\"237\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"241\" y1=\"251\" x2=\"246\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"250\" y1=\"251\" x2=\"255\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"259\" y1=\"251\" x2=\"264\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"268\" y1=\"251\" x2=\"273\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"277\" y1=\"251\" x2=\"282\" y2=\"244\" stroke=\"#ffffff\" stroke-width=\"2.6\"/></svg>"};
const NS = 'http://www.w3.org/2000/svg';
const ON = '#ffffff', OFF = '#2c2c2c', GREY = '#a8a8a8', RED = '#ff5c50';
const SANS = "'Orbitron', sans-serif", MONO = "'Share Tech Mono', monospace";

// approximate country centres "CC:lat,lon"
const CENTRES = 'AD:42,1;AE:24,54;AF:34,66;AL:41,20;AM:40,45;AO:-12,18;AR:-35,-65;AT:47,14;AU:-25,134;AZ:40,48;BA:44,18;BD:24,90;BE:51,4;BF:12,-2;BG:43,25;BH:26,51;BI:-3,30;BJ:9,2;BN:5,115;BO:-17,-64;BR:-10,-53;BS:24,-77;BT:28,90;BW:-22,24;BY:53,28;BZ:17,-89;CA:56,-106;CD:-3,23;CF:7,21;CG:-1,15;CH:47,8;CI:8,-5;CL:-33,-71;CM:6,12;CN:35,103;CO:4,-73;CR:10,-84;CU:22,-79;CV:16,-24;CY:35,33;CZ:50,15;DE:51,10;DJ:12,43;DK:56,10;DO:19,-70;DZ:28,3;EC:-1,-78;EE:59,26;EG:27,30;ER:15,39;ES:40,-4;ET:9,40;FI:64,26;FJ:-18,178;FR:47,2;GA:-1,12;GB:54,-2;GE:42,43;GH:8,-1;GI:36,-5;GL:72,-40;GM:13,-15;GN:10,-11;GQ:2,10;GR:39,22;GT:16,-90;GW:12,-15;GY:5,-59;HK:22,114;HN:15,-87;HR:45,16;HT:19,-72;HU:47,19;ID:-2,118;IE:53,-8;IL:31,35;IM:54,-5;IN:22,79;IQ:33,44;IR:32,53;IS:65,-18;IT:42,12;JE:49,-2;JM:18,-77;JO:31,36;JP:36,138;KE:0,38;KG:41,75;KH:13,105;KP:40,127;KR:36,128;KW:29,48;KY:19,-81;KZ:48,67;LA:18,103;LB:34,36;LI:47,10;LK:7,81;LR:6,-9;LS:-30,28;LT:55,24;LU:50,6;LV:57,25;LY:27,17;MA:32,-6;MC:44,7;MD:47,28;ME:43,19;MG:-19,47;MK:42,22;ML:17,-4;MM:21,96;MN:47,104;MO:22,114;MR:20,-11;MT:36,14;MU:-20,58;MV:3,73;MW:-13,34;MX:23,-102;MY:4,102;MZ:-18,35;NA:-22,17;NC:-21,166;NE:17,8;NG:9,8;NI:13,-85;NL:52,5;NO:62,10;NP:28,84;NZ:-41,174;OM:21,56;PA:9,-80;PE:-9,-75;PG:-6,145;PH:13,122;PK:30,69;PL:52,19;PR:18,-66;PS:32,35;PT:39,-8;PY:-23,-58;QA:25,51;RE:-21,56;RO:46,25;RS:44,21;RU:60,90;RW:-2,30;SA:24,45;SC:-5,55;SD:15,30;SE:62,15;SG:1,104;SI:46,15;SK:49,19;SL:9,-12;SM:44,12;SN:14,-14;SO:5,46;SR:4,-56;SS:7,30;SV:14,-89;SY:35,38;SZ:-26,31;TD:15,19;TG:8,1;TH:15,101;TJ:39,71;TM:39,59;TN:34,9;TR:39,35;TT:11,-61;TW:24,121;TZ:-6,35;UA:49,32;UG:1,32;US:39,-98;UY:-33,-56;UZ:41,64;VA:42,12;VE:7,-66;VG:18,-65;VN:16,106;XK:43,21;YE:15,48;ZA:-29,25;ZM:-15,28;ZW:-19,30'
  .split(';').reduce((all, item) => { const [cc, v] = item.split(':'); const [lat, lon] = v.split(',').map(Number); all[cc] = { lat, lon }; return all; }, {});

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rad = (d) => d * Math.PI / 180;
const pad = (n, w = 2) => String(n).padStart(w, '0');

function el(tag, attrs = {}, parent) {
  const node = document.createElementNS(NS, tag);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  if (parent) parent.appendChild(node);
  return node;
}
function label(parent, value, attrs) {
  const node = el('text', { 'font-family': MONO, 'font-size': 8, fill: ON, 'letter-spacing': 0.6, ...attrs }, parent);
  node.textContent = value;
  return node;
}
// shorten with an ellipsis until the text fits
function fit(node, value, max) {
  let str = String(value);
  node.textContent = str;
  while (max && str.length > 1 && node.getComputedTextLength() > max) {
    str = str.slice(0, -1);
    node.textContent = str + '…';
  }
}

function shell(container, name, width = 330) {
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;display:block;line-height:0;width:' + width + 'px';
  host.dataset.hud = name;
  container.replaceChildren(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = ART[name];
  const svg = root.querySelector('svg');
  svg.style.cssText += ';display:block;width:100%;height:auto;overflow:visible';
  const bind = (key) => svg.querySelector('[data-bind="' + key + '"]');
  const parts = (group) => [...svg.querySelectorAll('[data-sample="' + group + '"]')];
  // put an empty live layer where a sample group was, then remove the sample
  const layer = (group) => {
    const old = parts(group);
    const g = el('g', { 'data-live': group });
    old[0].parentNode.insertBefore(g, old[0]);
    old.forEach((n) => n.remove());
    return g;
  };
  const text = (key, value) => { const n = bind(key); if (n) fit(n, value, Number(n.dataset.maxW)); };
  // numbers get smaller instead of being cut off
  const number = (key, value) => {
    const n = bind(key);
    if (!n) return;
    n.dataset.size = n.dataset.size || n.getAttribute('font-size');
    let size = Number(n.dataset.size);
    n.setAttribute('font-size', size);
    n.textContent = value;
    while (size > 5 && n.getComputedTextLength() > Number(n.dataset.maxW)) n.setAttribute('font-size', (size -= 0.5));
  };
  const staticText = (value) => [...svg.querySelectorAll('text')].find((t) => !t.dataset.bind && t.textContent === value);
  const click = (attrs, handler, title) => {
    const r = el('rect', { fill: '#000', 'fill-opacity': 0, ...attrs }, svg);
    r.style.cursor = 'pointer';
    r.addEventListener('click', handler);
    if (title) el('title', {}, r).textContent = title;
    return r;
  };
  return { host, svg, bind, parts, layer, text, number, staticText, click, destroy: () => host.remove() };
}
// draw now, and again once the web fonts have loaded
function live(ui, render) {
  let alive = true;
  render();
  if (document.fonts) document.fonts.ready.then(() => alive && render());
  return () => { alive = false; ui.destroy(); };
}

/* ====================== AIRSPACE ====================== */
export function createAirspace(container, options = {}) {
  const ui = shell(container, 'airspace', options.width);
  const { svg } = ui;
  let data = null, home = null, locationError = false, selected = null;
  for (let i = 0; i < 6; i++) ['callsign', 'level'].forEach((k) => ui.bind('plane-' + i + '-' + k)?.remove());
  const sky = ui.layer('aircraft');
  const scan = el('g', { 'data-live': 'scan' });
  sky.parentNode.insertBefore(scan, sky);
  const ring = el('ellipse', { cx: 158, cy: 162, rx: 4, ry: 1.2, fill: 'none', stroke: ON, 'stroke-width': 0.8 }, scan);
  [['rx', '4;82'], ['ry', '1.2;24'], ['opacity', '0.7;0']].forEach(([attributeName, values]) =>
    el('animate', { attributeName, values, dur: '3.2s', repeatCount: 'indefinite' }, ring));
  const tabs = [...svg.querySelectorAll('path')].filter((p) => /^M\d+ 206 L/.test(p.getAttribute('d') || ''));
  let shown = [];
  tabs.forEach((_, i) => ui.click({ x: 22 + i * 82, y: 206, width: 70, height: 25 }, () => { if (shown[i]) { selected = shown[i].id; render(); } }));

  const flight = (alt) => 'FL' + pad(Math.max(0, Math.round(alt / 100)), 3);
  function measure(a) {
    const east = (((a.lon - home.lon + 540) % 360) - 180) * 111.32 * Math.cos(rad(home.lat));
    const north = (a.lat - home.lat) * 110.57;
    return { ...a, east, north, km: Math.hypot(east, north) };
  }
  function place(a) {
    const e = clamp(a.east / 100, -1, 1), v = (1 - clamp(a.north / 100, -1, 1)) / 2;
    const ground = 128 + 68 * v, x = 158 + e * (86 + 48 * v);
    return { x, ground, y: ground - 66 * clamp(a.altFt, 0, 40000) / 40000 };
  }
  function closest(a) {
    if (!num(a.speedKt) || !num(a.track) || a.speedKt < 30) return '--';
    const vx = Math.sin(rad(a.track)) * a.speedKt * 1.852, vy = Math.cos(rad(a.track)) * a.speedKt * 1.852;
    const seconds = -(a.east * vx + a.north * vy) / (vx * vx + vy * vy) * 3600;
    return seconds > 0 && seconds < 6000 ? pad(Math.floor(seconds / 60)) + ':' + pad(Math.floor(seconds % 60)) : '--';
  }

  function render() {
    const ok = data && data.ok;
    shown = ok && home ? data.aircraft.map(measure).filter((a) => a.km <= 100).sort((a, b) => a.km - b.km) : [];
    const total = shown.length;
    shown = shown.slice(0, 5);
    const target = shown.find((a) => a.id === selected) || shown[0];

    sky.replaceChildren();
    // areas already used by fixed labels
    const used = [[36, 55, 68, 69], [150, 120, 166, 136], [31, 154, 47, 170], [269, 154, 285, 170], [150, 188, 166, 202], [143, 168, 173, 183]];
    const claim = (x, y, w, h) => {
      if (x < 14 || x + w > 297 || y < 52 || y + h > 202 || used.some((u) => x < u[2] && x + w > u[0] && y < u[3] && y + h > u[1])) return false;
      used.push([x, y, x + w, y + h]);
      return true;
    };
    const ordered = target ? [target, ...shown.filter((a) => a !== target)] : [];
    ordered.forEach((a) => { const p = place(a); used.push([p.x - 8, p.y - 8, p.x + 8, p.y + 8]); });
    ordered.forEach((a) => {
      const p = place(a), main = a === target;
      el('line', { x1: p.x, y1: p.y + 5, x2: p.x, y2: p.ground, stroke: main ? ON : '#9a9a9a', 'stroke-width': 0.9, 'stroke-dasharray': '3 2' }, sky);
      el('ellipse', { cx: p.x, cy: p.ground, rx: 6, ry: 2.4, fill: ON, 'fill-opacity': 0.18, stroke: ON, 'stroke-width': 0.8 }, sky);
      for (let y = p.ground - 6; y > p.y + 8; y -= 10) el('line', { x1: p.x - 2.5, y1: y, x2: p.x + 2.5, y2: y, stroke: GREY, 'stroke-width': 0.8 }, sky);
      if (main) el('line', { x1: 158, y1: 162, x2: p.x, y2: p.y, stroke: ON, 'stroke-width': 1.1, 'stroke-dasharray': '1 3', 'stroke-linecap': 'round' }, sky);
      const heading = num(a.track) ? a.track : 0;
      const hit = el('circle', { cx: p.x, cy: p.y, r: 10, fill: '#000', 'fill-opacity': 0, 'data-plane': a.id }, sky);
      hit.style.cursor = 'pointer';
      hit.addEventListener('pointerdown', () => { selected = a.id; render(); });
      if (num(a.track)) for (let i = 1; i <= 6; i++) {
        const x = p.x - Math.sin(rad(heading)) * (5 + i * 3.4), y = p.y + Math.cos(rad(heading)) * (5 + i * 2.2);
        if (x > 16 && x < 295 && y > 53 && y < 200) el('circle', { cx: x, cy: y, r: 1.3, fill: ON, opacity: 0.75 - i * 0.1 }, sky);
      }
      el('path', { d: 'M0 -8 L6 6 L0 2.5 L-6 6 Z', fill: ON, stroke: '#000', 'stroke-width': 0.8, transform: `translate(${p.x} ${p.y}) rotate(${heading})`, 'pointer-events': 'none' }, sky);
      if (main) {
        const x = p.x, y = p.y;
        el('path', { d: `M${x - 12} ${y - 6} v-6 h6 M${x + 6} ${y - 12} h6 v6 M${x + 12} ${y + 6} v6 h-6 M${x - 6} ${y + 12} h-6 v-6`, fill: 'none', stroke: ON, 'stroke-width': 1.4 }, sky);
        const bx = clamp(x - 25, 70, 245), by = y - 29 >= 52 ? y - 29 : y + 16;
        used.push([bx, by, bx + 50, by + 13]);
        el('rect', { x: bx, y: by, width: 50, height: 13, fill: ON }, sky);
        const t = label(sky, '', { x: bx + 25, y: by + 9.5, 'text-anchor': 'middle', fill: '#000', 'font-family': SANS, 'font-size': 7.8, 'font-weight': 700, 'letter-spacing': 0.8 });
        fit(t, a.callsign, 46);
        return;
      }
      const spot = [[-46, -4], [7, -4], [-19, -29], [-19, 10], [-46, -23], [7, -23]]
        .map(([dx, dy]) => [p.x + dx, p.y + dy]).find(([x, y]) => claim(x, y, 39, 19));
      if (!spot) return; // still listed in the tabs below
      el('rect', { x: spot[0], y: spot[1], width: 39, height: 19, fill: '#000', opacity: 0.85 }, sky);
      fit(label(sky, '', { x: spot[0] + 1, y: spot[1] + 8, 'font-size': 8.4 }), a.callsign, 38);
      label(sky, flight(a.altFt), { x: spot[0] + 1, y: spot[1] + 17, fill: GREY });
    });

    tabs.forEach((tab, i) => {
      const a = shown[i], active = !!a && a === target;
      tab.setAttribute('fill', active ? ON : '#050505');
      tab.setAttribute('stroke', active ? ON : '#8d8d8d');
      ui.bind('tab-' + i + '-callsign').setAttribute('fill', active ? '#000' : ON);
      ui.bind('tab-' + i + '-level').setAttribute('fill', active ? '#333' : GREY);
      ui.text('tab-' + i + '-callsign', a ? a.callsign : '');
      ui.text('tab-' + i + '-level', a ? flight(a.altFt) : '');
    });

    const status = locationError ? 'NO GPS' : !data ? 'SCAN...' : !ok ? 'NO FEED' : 'CLEAR';
    ui.number('target-callsign', target ? target.callsign : status);
    ui.text('target-type-reg', target ? (target.type || '--') + ' · ' + (target.reg || '--') : locationError ? 'ALLOW LOCATION' : ok ? 'NO AIRCRAFT' : '--');
    ui.number('target-altitude', target ? Math.round(target.altFt).toLocaleString('en-US') + ' FT' : '--');
    ui.number('target-speed', target && num(target.speedKt) ? Math.round(target.speedKt) + ' KT' : '--');
    const side = target ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((Math.atan2(target.east, target.north) * 180 / Math.PI + 360) / 45) % 8] : '';
    ui.number('target-range', target ? Math.round(target.km) + ' KM ' + side : '--');
    ui.number('closest-in', target ? closest(target) : '--');
    ui.text('aircraft-count', 'ADSB.FI · ' + (ok ? pad(total) : '--'));
  }
  const credit = ui.click({ x: 344, y: 234, width: 74, height: 11 }, () => window.open('https://adsb.fi/', '_blank', 'noopener'), 'Aircraft data: adsb.fi');
  credit.style.cursor = 'pointer';
  const destroy = live(ui, render);
  return { update(next, where, noLocation) { data = next; if (where) home = where; locationError = !!noLocation && !home; render(); }, destroy };
}

/* ====================== POSITION AND DATA ====================== */
let running = null;
export function startAirspace(options = {}) {
  if (running) running.destroy();
  const api = (options.api || 'http://127.0.0.1:8787').replace(/\/$/, '');
  const slot = document.createElement('div');
  slot.id = 'hud-slot-airspace';
  slot.style.cssText = 'position:fixed;right:14px;top:312px;z-index:1000;line-height:0';
  document.body.appendChild(slot);
  const air = createAirspace(slot);

  // same width as Global Grid, 10px below it: 396 x 238 at top 312 on a 1680 x 962 window
  function layout() {
    const width = Math.max(260, Math.min(396, Math.floor(innerWidth / 2 - innerHeight * 0.462 - 40)));
    slot.style.top = Math.round(64 + width * 0.6 + 10) + 'px';
    slot.style.width = width + 'px';
    slot.firstElementChild.style.width = width + 'px';
  }
  layout();
  addEventListener('resize', layout);

  let alive = true, timer = null, locateTimer = null, home = options.location || null, noLocation = false, last = null;
  async function poll() {
    clearTimeout(timer);
    let next = 10000;
    if (home && !document.hidden) {
      let data;
      try {
        const r = await fetch(api + '/v1/hud/air?lat=' + home.lat.toFixed(2) + '&lon=' + home.lon.toFixed(2), { signal: AbortSignal.timeout(9000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        data = await r.json();
      } catch (e) { data = { ok: false, error: e.message }; }
      if (!alive) return;
      if (data.error === 'wait') next = 1500;
      else { last = data; try { air.update(last, home); } catch (e) { console.error('Airspace:', e); } }
    }
    if (alive) { clearTimeout(timer); timer = setTimeout(poll, next); }
  }
  // your location is rounded to about 1 km before it is sent for the aircraft search
  function locate() {
    if (home || !alive) return;
    const failed = () => { noLocation = true; air.update(last, null, true); locateTimer = setTimeout(locate, 60000); };
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition((p) => {
      if (!alive) return;
      home = { lat: p.coords.latitude, lon: p.coords.longitude };
      noLocation = false;
      poll();
    }, failed, { timeout: 15000, maximumAge: 600000 });
  }
  poll();
  locate();

  const instance = {
    destroy() {
      alive = false;
      clearTimeout(timer);
      clearTimeout(locateTimer);
      removeEventListener('resize', layout);
      air.destroy();
      slot.remove();
      if (running === instance) running = null;
    },
  };
  running = instance;
  return instance;
}
