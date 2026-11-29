// HUD widget: Agent Cortex. Exact artwork, live agent activity, fixed position (right column, under Airspace). Do not edit.
// Usage:  import { startAgentCortex } from './agent-cortex.js'
//         const cortex = startAgentCortex({ api: 'http://127.0.0.1:8787' });   // later: cortex.destroy()
// Agent in the Node backend:  agent.start/plan/tool/verify/speak/note/error/done/stats from hud-backend.mjs
// Agent in the browser:       window.dispatchEvent(new CustomEvent('hud:agent', { detail: { type: 'start', text } }))
//   types: start, plan, tool (name, text), verify, speak, note, error, done, stats (model, latencyMs, tokens, contextUsed, contextLimit)

const ART = {"cortex": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 440 264\" width=\"100%\" height=\"100%\" style=\"display:block;overflow:visible;filter:drop-shadow(0 0 5px rgba(255,255,255,0.28));\" aria-label=\"ctx widget\" role=\"img\" data-widget=\"04-agent-cortex\"><defs><pattern id=\"ctxdots\" width=\"9\" height=\"9\" patternUnits=\"userSpaceOnUse\"><circle cx=\"1.2\" cy=\"1.2\" r=\"0.65\" fill=\"#333333\"/></pattern><pattern id=\"ctxhaz\" width=\"9\" height=\"9\" patternUnits=\"userSpaceOnUse\" patternTransform=\"rotate(45)\"><rect width=\"4.5\" height=\"9\" fill=\"#ffffff\"/></pattern></defs><rect x=\"8\" y=\"52\" width=\"14\" height=\"5\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"53\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"52\" width=\"14\" height=\"5\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"53\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"64\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"65\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"64\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"65\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"76\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"77\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"76\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"77\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"88\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"89\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"88\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"89\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"100\" width=\"14\" height=\"5\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"101\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"100\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"101\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"112\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"113\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"112\" width=\"14\" height=\"5\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"113\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"124\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"125\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"124\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"125\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"136\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"137\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"136\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"137\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"148\" width=\"14\" height=\"5\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"149\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"148\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"149\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"160\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"161\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"160\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"161\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"172\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"173\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"172\" width=\"14\" height=\"5\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"173\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"184\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"185\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"184\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"185\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"196\" width=\"14\" height=\"5\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"197\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"196\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"197\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"208\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"209\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"208\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"209\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"8\" y=\"220\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"2\" y=\"221\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"418\" y=\"220\" width=\"14\" height=\"5\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"434\" y=\"221\" width=\"4\" height=\"3\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"52\" y=\"246\" width=\"5\" height=\"11\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"66.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"81\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"95.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"110\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"124.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"139\" y=\"246\" width=\"5\" height=\"11\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"153.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"168\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"182.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"197\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"211.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"226\" y=\"246\" width=\"5\" height=\"11\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"240.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"255\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"269.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"284\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"298.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"313\" y=\"246\" width=\"5\" height=\"11\" fill=\"#a8a8a8\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"327.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"342\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"356.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"371\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"385.5\" y=\"246\" width=\"5\" height=\"11\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><path data-frame=\"1\" d=\"M28 30 L400 30 L418 48 L418 232 L404 246 L40 246 L22 228 L22 36 Z\" fill=\"#000000\" stroke=\"#ffffff\" stroke-width=\"1.4\"/><path d=\"M29.86 34.5 L398.14 34.5 L413.5 49.86 L413.5 230.14 L402.14 241.5 L41.86 241.5 L26.5 226.14 L26.5 37.86 Z\" fill=\"url(#ctxdots)\" stroke=\"#8a8a8a\" stroke-width=\"0.8\"/><path d=\"M30 6 L218 6 L233 18 L300 18 L314 32 L41 32 L30 24 Z\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><text x=\"41\" y=\"24\" font-family=\"'Orbitron', sans-serif\" font-size=\"14.5\" fill=\"#000000\" text-anchor=\"start\" letter-spacing=\"3.2\" font-weight=\"800\">AGENT CORTEX</text><line x1=\"41\" y1=\"28.5\" x2=\"202\" y2=\"28.5\" stroke=\"#777777\" stroke-width=\"1\"/><line x1=\"242\" y1=\"15\" x2=\"248\" y2=\"7\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"250\" y1=\"15\" x2=\"256\" y2=\"7\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"258\" y1=\"15\" x2=\"264\" y2=\"7\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"266\" y1=\"15\" x2=\"272\" y2=\"7\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"274\" y1=\"15\" x2=\"280\" y2=\"7\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"282\" y1=\"15\" x2=\"288\" y2=\"7\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"290\" y1=\"15\" x2=\"296\" y2=\"7\" stroke=\"#ffffff\" stroke-width=\"2.6\"/><line x1=\"244\" y1=\"24\" x2=\"296\" y2=\"24\" stroke=\"#777777\" stroke-width=\"1\"/><line x1=\"244\" y1=\"28\" x2=\"251\" y2=\"28\" stroke=\"#000000\" stroke-width=\"2.2\"/><line x1=\"254\" y1=\"28\" x2=\"261\" y2=\"28\" stroke=\"#000000\" stroke-width=\"2.2\"/><line x1=\"264\" y1=\"28\" x2=\"271\" y2=\"28\" stroke=\"#000000\" stroke-width=\"2.2\"/><text x=\"404\" y=\"52\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"end\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"model-name\" data-max-w=\"180\">MODEL: [YOUR LLM]</text><circle cx=\"36\" cy=\"46\" r=\"2.6\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"0.9\"/><line x1=\"88\" y1=\"86\" x2=\"121\" y2=\"86\" stroke=\"#ffffff\" stroke-width=\"1.4\" stroke-dasharray=\"4 2.5\" data-sample=\"pipeline\"/><path d=\"M119 82 L125 86 L119 90 Z\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"pipeline\"/><path d=\"M76 68.68 L86 86 L76 103.32 L56 103.32 L46 86 L56 68.68 Z\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-sample=\"pipeline\"/><text x=\"66\" y=\"90\" font-family=\"'Orbitron', sans-serif\" font-size=\"9\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">01</text><text x=\"66\" y=\"129\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">LISTEN</text><line x1=\"165\" y1=\"86\" x2=\"198\" y2=\"86\" stroke=\"#ffffff\" stroke-width=\"1.4\" stroke-dasharray=\"4 2.5\" data-sample=\"pipeline\"/><path d=\"M196 82 L202 86 L196 90 Z\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"pipeline\"/><path d=\"M153 68.68 L163 86 L153 103.32 L133 103.32 L123 86 L133 68.68 Z\" fill=\"#ffffff\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-sample=\"pipeline\"/><text x=\"143\" y=\"90\" font-family=\"'Orbitron', sans-serif\" font-size=\"9\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">02</text><text x=\"143\" y=\"129\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">PLAN</text><line x1=\"242\" y1=\"86\" x2=\"275\" y2=\"86\" stroke=\"#2c2c2c\" stroke-width=\"1.4\" stroke-dasharray=\"4 2.5\" data-sample=\"pipeline\"/><path d=\"M273 82 L279 86 L273 90 Z\" fill=\"#2c2c2c\" stroke=\"none\" stroke-width=\"1\" data-sample=\"pipeline\"/><path d=\"M230 68.68 L240 86 L230 103.32 L210 103.32 L200 86 L210 68.68 Z\" fill=\"#000000\" stroke=\"#ffffff\" stroke-width=\"1.2\" data-sample=\"pipeline\"/><circle cx=\"220\" cy=\"86\" r=\"28\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"0.8\" stroke-dasharray=\"6 3\" data-sample=\"pipeline\"/><line x1=\"220\" y1=\"56\" x2=\"220\" y2=\"53\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"227.76\" y1=\"57.02\" x2=\"228.54\" y2=\"54.12\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"235\" y1=\"60.02\" x2=\"236.5\" y2=\"57.42\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"241.21\" y1=\"64.79\" x2=\"243.33\" y2=\"62.67\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"245.98\" y1=\"71\" x2=\"248.58\" y2=\"69.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"248.98\" y1=\"78.24\" x2=\"251.88\" y2=\"77.46\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"250\" y1=\"86\" x2=\"253\" y2=\"86\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"248.98\" y1=\"93.76\" x2=\"251.88\" y2=\"94.54\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"245.98\" y1=\"101\" x2=\"248.58\" y2=\"102.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"241.21\" y1=\"107.21\" x2=\"243.33\" y2=\"109.33\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"235\" y1=\"111.98\" x2=\"236.5\" y2=\"114.58\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"227.76\" y1=\"114.98\" x2=\"228.54\" y2=\"117.88\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"220\" y1=\"116\" x2=\"220\" y2=\"119\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"212.24\" y1=\"114.98\" x2=\"211.46\" y2=\"117.88\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"205\" y1=\"111.98\" x2=\"203.5\" y2=\"114.58\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"198.79\" y1=\"107.21\" x2=\"196.67\" y2=\"109.33\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"194.02\" y1=\"101\" x2=\"191.42\" y2=\"102.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"191.02\" y1=\"93.76\" x2=\"188.12\" y2=\"94.54\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"190\" y1=\"86\" x2=\"187\" y2=\"86\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"191.02\" y1=\"78.24\" x2=\"188.12\" y2=\"77.46\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"194.02\" y1=\"71\" x2=\"191.42\" y2=\"69.5\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"198.79\" y1=\"64.79\" x2=\"196.67\" y2=\"62.67\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"205\" y1=\"60.02\" x2=\"203.5\" y2=\"57.42\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><line x1=\"212.24\" y1=\"57.02\" x2=\"211.46\" y2=\"54.12\" stroke=\"#a8a8a8\" stroke-width=\"0.8\" data-sample=\"pipeline\"/><path d=\"M220 74 A12 12 0 0 1 227.22 76.42\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"4\" data-sample=\"pipeline\"/><path d=\"M228.49 77.51 A12 12 0 0 1 231.88 84.33\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"4\" data-sample=\"pipeline\"/><path d=\"M232 86 A12 12 0 0 1 229.58 93.22\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"4\" data-sample=\"pipeline\"/><path d=\"M228.49 94.49 A12 12 0 0 1 221.67 97.88\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"4\" data-sample=\"pipeline\"/><path d=\"M220 98 A12 12 0 0 1 212.78 95.58\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"4\" data-sample=\"pipeline\"/><path d=\"M211.51 94.49 A12 12 0 0 1 208.12 87.67\" fill=\"none\" stroke=\"#2c2c2c\" stroke-width=\"4\" data-sample=\"pipeline\"/><path d=\"M208 86 A12 12 0 0 1 210.42 78.78\" fill=\"none\" stroke=\"#2c2c2c\" stroke-width=\"4\" data-sample=\"pipeline\"/><path d=\"M211.51 77.51 A12 12 0 0 1 218.33 74.12\" fill=\"none\" stroke=\"#2c2c2c\" stroke-width=\"4\" data-sample=\"pipeline\"/><text x=\"220\" y=\"90\" font-family=\"'Orbitron', sans-serif\" font-size=\"9\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">03</text><text x=\"220\" y=\"129\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#ffffff\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">TOOL</text><line x1=\"319\" y1=\"86\" x2=\"352\" y2=\"86\" stroke=\"#2c2c2c\" stroke-width=\"1.4\" stroke-dasharray=\"4 2.5\" data-sample=\"pipeline\"/><path d=\"M350 82 L356 86 L350 90 Z\" fill=\"#2c2c2c\" stroke=\"none\" stroke-width=\"1\" data-sample=\"pipeline\"/><path d=\"M307 68.68 L317 86 L307 103.32 L287 103.32 L277 86 L287 68.68 Z\" fill=\"#000000\" stroke=\"#2c2c2c\" stroke-width=\"1.2\" data-sample=\"pipeline\"/><text x=\"297\" y=\"90\" font-family=\"'Orbitron', sans-serif\" font-size=\"9\" fill=\"#a8a8a8\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">04</text><text x=\"297\" y=\"129\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#a8a8a8\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">VERIFY</text><path d=\"M384 68.68 L394 86 L384 103.32 L364 103.32 L354 86 L364 68.68 Z\" fill=\"#000000\" stroke=\"#2c2c2c\" stroke-width=\"1.2\" data-sample=\"pipeline\"/><text x=\"374\" y=\"90\" font-family=\"'Orbitron', sans-serif\" font-size=\"9\" fill=\"#a8a8a8\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">05</text><text x=\"374\" y=\"129\" font-family=\"'Orbitron', sans-serif\" font-size=\"8\" fill=\"#a8a8a8\" text-anchor=\"middle\" letter-spacing=\"1.6\" font-weight=\"700\">SPEAK</text><path d=\"M36 146 L45 138 L217 138 L226 146 L217 154 L45 154 Z\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><text x=\"50\" y=\"149.02\" font-family=\"'Orbitron', sans-serif\" font-size=\"8.4\" fill=\"#000000\" text-anchor=\"start\" letter-spacing=\"1.6\" font-weight=\"700\" data-bind=\"running-banner\" data-max-w=\"165\">RUNNING: WEB_SEARCH</text><path d=\"M234 136 L303 136 L312 145 L312 172 L243 172 L234 163 Z\" fill=\"#050505\" stroke=\"#8d8d8d\" stroke-width=\"0.9\"/><text x=\"241\" y=\"147\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"1.2\" font-weight=\"400\">LATENCY</text><text x=\"241\" y=\"164\" font-family=\"'Orbitron', sans-serif\" font-size=\"13\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"1.6\" font-weight=\"700\" data-bind=\"latency-ms\" data-max-w=\"34\">840</text><text x=\"279\" y=\"164\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\">ms</text><path d=\"M327 136 L408 136 L408 163 L399 172 L318 172 L318 145 Z\" fill=\"#050505\" stroke=\"#8d8d8d\" stroke-width=\"0.9\"/><text x=\"325\" y=\"147\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"1.2\" font-weight=\"400\">CONTEXT</text><text x=\"325\" y=\"164\" font-family=\"'Orbitron', sans-serif\" font-size=\"13\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"1.6\" font-weight=\"700\" data-bind=\"context-percent\" data-max-w=\"38\">38%</text><rect x=\"367\" y=\"154\" width=\"3.5\" height=\"10\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"context-bar\"/><rect x=\"372.1\" y=\"154\" width=\"3.5\" height=\"10\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"context-bar\"/><rect x=\"377.2\" y=\"154\" width=\"3.5\" height=\"10\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"context-bar\"/><rect x=\"382.3\" y=\"154\" width=\"3.5\" height=\"10\" fill=\"#2c2c2c\" stroke=\"none\" stroke-width=\"1\" data-sample=\"context-bar\"/><rect x=\"387.4\" y=\"154\" width=\"3.5\" height=\"10\" fill=\"#2c2c2c\" stroke=\"none\" stroke-width=\"1\" data-sample=\"context-bar\"/><rect x=\"392.5\" y=\"154\" width=\"3.5\" height=\"10\" fill=\"#2c2c2c\" stroke=\"none\" stroke-width=\"1\" data-sample=\"context-bar\"/><rect x=\"397.6\" y=\"154\" width=\"3.5\" height=\"10\" fill=\"#2c2c2c\" stroke=\"none\" stroke-width=\"1\" data-sample=\"context-bar\"/><text x=\"36\" y=\"166\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"step-elapsed\" data-max-w=\"185\">STEP 3/5  \u00b7  ELAPSED 00:04.2</text><line x1=\"34\" y1=\"178\" x2=\"408\" y2=\"178\" stroke=\"#ffffff\" stroke-width=\"0.8\"/><g opacity=\"0.45\"><text x=\"36\" y=\"190\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.8\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-0-time\" data-max-w=\"52\">14:24:58</text><rect x=\"90\" y=\"182.5\" width=\"28\" height=\"10\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"log-badges\"/><text x=\"104\" y=\"190\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-0-tag\" data-max-w=\"24\">HEAR</text><text x=\"126\" y=\"190\" font-family=\"'Share Tech Mono', monospace\" font-size=\"9\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-0-message\" data-max-w=\"280\">\"scan my network for new devices\"</text></g><g opacity=\"0.63\"><text x=\"36\" y=\"202\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.8\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-1-time\" data-max-w=\"52\">14:24:59</text><rect x=\"90\" y=\"194.5\" width=\"28\" height=\"10\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"log-badges\"/><text x=\"104\" y=\"202\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-1-tag\" data-max-w=\"24\">PLAN</text><text x=\"126\" y=\"202\" font-family=\"'Share Tech Mono', monospace\" font-size=\"9\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-1-message\" data-max-w=\"280\">tool=lan_scan  confidence 0.94</text></g><g opacity=\"0.81\"><text x=\"36\" y=\"214\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.8\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-2-time\" data-max-w=\"52\">14:25:00</text><rect x=\"90\" y=\"206.5\" width=\"28\" height=\"10\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"log-badges\"/><text x=\"104\" y=\"214\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-2-tag\" data-max-w=\"24\">CALL</text><text x=\"126\" y=\"214\" font-family=\"'Share Tech Mono', monospace\" font-size=\"9\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-2-message\" data-max-w=\"280\">lan_scan(subnet='192.168.1.0/24')</text></g><g opacity=\"0.99\"><text x=\"36\" y=\"226\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.8\" fill=\"#a8a8a8\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-3-time\" data-max-w=\"52\">14:25:02</text><rect x=\"90\" y=\"218.5\" width=\"28\" height=\"10\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"log-badges\"/><text x=\"104\" y=\"226\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.4\" fill=\"#000000\" text-anchor=\"middle\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-3-tag\" data-max-w=\"24\">WAIT</text><text x=\"126\" y=\"226\" font-family=\"'Share Tech Mono', monospace\" font-size=\"9\" fill=\"#ffffff\" text-anchor=\"start\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"log-3-message\" data-max-w=\"280\">9 hosts found, resolving names_</text></g><rect x=\"300\" y=\"218\" width=\"5\" height=\"9\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\" data-sample=\"log-badges\"/><text x=\"400\" y=\"238\" font-family=\"'Share Tech Mono', monospace\" font-size=\"8.6\" fill=\"#a8a8a8\" text-anchor=\"end\" letter-spacing=\"0.6\" font-weight=\"400\" data-bind=\"token-count\" data-max-w=\"100\">TOKENS 2.1K</text><rect x=\"40\" y=\"232\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"43.5\" y=\"232\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"47\" y=\"232\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"49.5\" y=\"232\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"52\" y=\"232\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"54.5\" y=\"232\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"56.4\" y=\"232\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"58.3\" y=\"232\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"61.8\" y=\"232\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"65.3\" y=\"232\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"67.2\" y=\"232\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"69.7\" y=\"232\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"71.6\" y=\"232\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"75.1\" y=\"232\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"78.6\" y=\"232\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"80.5\" y=\"232\" width=\"2.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"84\" y=\"232\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"86.5\" y=\"232\" width=\"0.8\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/><rect x=\"88.4\" y=\"232\" width=\"1.4\" height=\"6\" fill=\"#ffffff\" stroke=\"none\" stroke-width=\"1\"/></svg>"};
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

/* ====================== AGENT CORTEX ====================== */
function withoutModel(entry, model) {
  let message = String(entry.message);
  if (entry.tag === 'PLAN' && /^asking\s/i.test(message)) return 'thinking';
  if (model) message = message.split(model).join('model');
  return message.replace(/[\w.\/:-]*nemotron[\w.\/:-]*/gi, 'model');
}
const QUIET_LIMIT = 90000;
function settle(next) {
  if (!next || !next.stage) return next;
  const last = next.log && next.log.length ? next.log[next.log.length - 1].at : 0;
  if (!last || Date.now() - last < QUIET_LIMIT) return next;
  return { ...next, stage: null, stale: true, elapsedMs: null };
}
export function createAgentCortex(container, options = {}) {
  const ui = shell(container, 'cortex', options.width);
  const { svg } = ui;
  const STAGES = ['listen', 'plan', 'tool', 'verify', 'speak'];
  const NAMES = { listen: 'LISTENING', plan: 'PLANNING', tool: 'RUNNING TOOL', verify: 'VERIFYING', speak: 'RESPONDING' };
  let data = null, signature = '';
  const pipeline = ui.layer('pipeline');
  const numbers = STAGES.map((_, i) => ui.staticText(pad(i + 1)));
  const names = STAGES.map((s) => ui.staticText(s.toUpperCase()));
  const context = ui.parts('context-bar');
  const badges = ui.parts('log-badges').filter((n) => n.getAttribute('width') === '28');
  const cursor = ui.parts('log-badges').find((n) => n.getAttribute('width') === '5');
  el('animate', { attributeName: 'opacity', values: '1;1;0;0', keyTimes: '0;0.5;0.5;1', dur: '1s', repeatCount: 'indefinite' }, cursor);

  function drawPipeline(current, visited) {
    pipeline.replaceChildren();
    const done = STAGES.map((s) => s !== current && visited.includes(s));
    STAGES.forEach((stage, i) => {
      const x = 66 + 77 * i, active = stage === current, reached = done[i] || active;
      if (i < 4) {
        const next = STAGES[i + 1], on = done[i] && (done[i + 1] || next === current);
        el('line', { x1: x + 22, y1: 86, x2: x + 55, y2: 86, stroke: on ? ON : OFF, 'stroke-width': 1.4, 'stroke-dasharray': '4 2.5' }, pipeline);
        el('path', { d: `M${x + 53} 82 L${x + 59} 86 L${x + 53} 90 Z`, fill: on ? ON : OFF }, pipeline);
      }
      el('path', { d: `M${x + 10} 68.68 L${x + 20} 86 L${x + 10} 103.32 L${x - 10} 103.32 L${x - 20} 86 L${x - 10} 68.68 Z`, fill: done[i] ? ON : '#000', stroke: reached ? ON : OFF, 'stroke-width': 1.2 }, pipeline);
      if (active) {
        const turn = (parent, dur, to) => el('animateTransform', { attributeName: 'transform', type: 'rotate', from: `0 ${x} 86`, to: `${to} ${x} 86`, dur, repeatCount: 'indefinite' }, parent);
        const outer = el('g', {}, pipeline);
        el('circle', { cx: x, cy: 86, r: 28, fill: 'none', stroke: ON, 'stroke-width': 0.8, 'stroke-dasharray': '6 3' }, outer);
        turn(outer, '12s', 360);
        const inner = el('g', {}, pipeline);
        const ring = 2 * Math.PI * 12;
        el('circle', { cx: x, cy: 86, r: 12, fill: 'none', stroke: OFF, 'stroke-width': 4, 'stroke-dasharray': `${ring / 8 - 1.5} 1.5` }, inner);
        el('circle', { cx: x, cy: 86, r: 12, fill: 'none', stroke: ON, 'stroke-width': 4, 'stroke-dasharray': `${ring * 0.6} ${ring * 0.4}` }, inner);
        turn(inner, '1.6s', 360);
      }
      numbers[i].setAttribute('fill', done[i] ? '#000' : active ? ON : GREY);
      numbers[i].parentNode.appendChild(numbers[i]); // keep numbers above the hexagons
      names[i].setAttribute('fill', reached ? ON : GREY);
    });
    if (!current) {
      const dot = el('circle', { cx: 66, cy: 86, r: 2.4, fill: ON, 'data-idle': '1' });
      el('animate', { attributeName: 'cx', values: '66;374', dur: '4s', repeatCount: 'indefinite' }, dot);
      pipeline.prepend(dot);
    }
  }

  function render() {
    const ok = data && data.ok !== false;
    const current = ok ? data.stage : null, visited = (ok && data.visited) || [];
    const next = JSON.stringify([current, visited]);
    if (next !== signature) { signature = next; drawPipeline(current, visited); }
    const banner = !data ? 'CONNECTING' : !ok ? 'NO FEED' : current === 'tool' && data.tool ? 'RUNNING: ' + data.tool.toUpperCase() : current ? NAMES[current] : ok && data.stale ? 'NO RESPONSE' : ok && data.log && data.log.length && data.log[data.log.length - 1].tag === 'FAIL' ? 'LAST RUN FAILED' : 'STANDBY';
    ui.text('running-banner', banner);
    const seconds = ok && num(data.elapsedMs) ? data.elapsedMs / 1000 : null;
    const elapsed = seconds === null ? '--' : pad(Math.floor(seconds / 60)) + ':' + (seconds % 60).toFixed(1).padStart(4, '0');
    ui.text('step-elapsed', 'STEP ' + (current ? STAGES.indexOf(current) + 1 : '-') + '/5  ·  ELAPSED ' + elapsed);
    ui.number('latency-ms', ok && num(data.latencyMs) ? Math.min(99999, data.latencyMs) : '--');
    const pct = ok && num(data.contextPercent) ? clamp(data.contextPercent, 0, 100) : null;
    ui.number('context-percent', pct === null ? '--' : Math.round(pct) + '%');
    context.forEach((n, i) => n.setAttribute('fill', pct !== null && i < Math.round(pct / 100 * context.length) ? ON : OFF));
    const tokens = ok && num(data.tokens) ? (data.tokens >= 1000 ? (data.tokens / 1000).toFixed(1) + 'K' : data.tokens) : '--';
    ui.text('token-count', 'TOKENS ' + tokens);
    ui.text('model-name', '');

    const entries = ((ok && data.log) || []).slice(-4);
    const offset = 4 - entries.length;
    for (let row = 0; row < 4; row++) {
      const entry = entries[row - offset];
      badges[row].style.display = entry ? '' : 'none';
      const time = entry ? new Date(entry.at).toLocaleTimeString('en-GB', { hour12: false }) : '';
      ui.text('log-' + row + '-time', time);
      ui.text('log-' + row + '-tag', entry ? entry.tag : '');
      ui.text('log-' + row + '-message', entry ? withoutModel(entry, data.model) : row === 3 && !entries.length ? 'waiting for agent activity' : '');
      ui.bind('log-' + row + '-message').setAttribute('fill', entry && entry.tag === 'FAIL' ? RED : ON);
    }
    const last = ui.bind('log-3-message');
    cursor.setAttribute('x', Math.min(402, 128 + last.getComputedTextLength()));
  }
  const destroy = live(ui, render);
  return { update(next) { data = settle(next); render(); }, destroy };
}

/* ====================== BROWSER AGENT EVENTS ====================== */
// same behaviour as the backend hooks, for an agent that runs in the page; nothing leaves the browser
const local = { used: false, stage: null, visited: [], tool: null, startedAt: null, endedAt: null, model: null, latencyMs: null, tokens: null, contextPercent: null, log: [] };
function hide(value) {
  return String(value ?? '')
    .replace(/\b(sk-|nvapi-|ghp_|gho_|github_pat_|AIza|xox[abp]-)[\w-]+/g, '[hidden]')
    .replace(/\bBearer\s+[\w.~+/=-]+/gi, 'Bearer [hidden]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[hidden]')
    .replace(/((?:api[_-]?key|access[_-]?token|token|password|passwd|secret|authorization)["']?\s*[=:]\s*["']?)(?!\[hidden\])[^\s"',}&]+/gi, '$1[hidden]')
    .replace(/(:\/\/[^\s/:@]+:)[^\s/@]+@/g, '$1[hidden]@')
    .replace(/\b[A-Za-z0-9+_-]{40,}\b/g, '[hidden]')
    .replace(/\s+/g, ' ').slice(0, 200);
}
function record(detail) {
  const e = detail || {};
  const TAGS = { start: 'HEAR', plan: 'PLAN', tool: 'CALL', verify: 'CHEK', speak: 'SAY', note: 'INFO', error: 'FAIL' };
  if (!TAGS[e.type] && e.type !== 'done' && e.type !== 'stats') return;
  local.used = true;
  if (e.type === 'stats') {
    if (e.model) local.model = String(e.model).slice(0, 60);
    if (num(e.latencyMs)) local.latencyMs = Math.round(e.latencyMs);
    if (num(e.tokens)) local.tokens = e.tokens;
    if (num(e.contextPercent)) local.contextPercent = e.contextPercent;
    else if (num(e.contextUsed) && e.contextLimit > 0) local.contextPercent = (e.contextUsed / e.contextLimit) * 100;
    return;
  }
  if (e.type === 'start') local.startedAt = null;
  if (['start', 'plan', 'tool', 'verify', 'speak'].includes(e.type)) {
    if (!local.startedAt || local.endedAt) Object.assign(local, { startedAt: Date.now(), endedAt: null, visited: [], tool: null });
    local.stage = e.type === 'start' ? 'listen' : e.type;
    if (!local.visited.includes(local.stage)) local.visited.push(local.stage);
  }
  if (e.type === 'tool') local.tool = String(e.name || 'tool').slice(0, 40);
  const message = e.text ?? (e.type === 'tool' ? e.name : undefined);
  if (TAGS[e.type] && message !== undefined && message !== null && message !== '') {
    local.log.push({ at: Date.now(), tag: TAGS[e.type], message: hide(message) });
    if (local.log.length > 20) local.log.shift();
  }
  if (e.type === 'done' || e.type === 'error') { local.stage = null; local.endedAt = Date.now(); }
}
const localSnapshot = () => ({ ok: true, ...local, elapsedMs: local.startedAt ? (local.endedAt || Date.now()) - local.startedAt : null });

/* ====================== POSITION AND DATA ====================== */
let running = null;
export function startAgentCortex(options = {}) {
  if (running) running.destroy();
  const api = (options.api || 'http://127.0.0.1:8787').replace(/\/$/, '');
  const slot = document.createElement('div');
  slot.id = 'hud-slot-cortex';
  slot.style.cssText = 'position:fixed;right:14px;top:510px;z-index:1000;line-height:0';
  document.body.appendChild(slot);
  const cortex = createAgentCortex(slot);

  // same width as the two widgets above, 10px below Airspace: 355 x 213 at top 510 on a 1680 x 962 window
  function layout() {
    const width = Math.max(260, Math.min(396, Math.floor(innerWidth / 2 - innerHeight * 0.462 - 40)));
    const top = Math.round(64 + 2 * (width * 0.6 + 10));
    slot.style.top = top + 'px';
    slot.style.width = width + 'px';
    slot.firstElementChild.style.width = width + 'px';
    // lets the chat box stay below this widget
    document.documentElement.style.setProperty('--hud-cortex-bottom', Math.round(top + width * 0.6) + 'px');
  }
  layout();
  addEventListener('resize', layout);

  let alive = true, timer = null;
  async function poll() {
    clearTimeout(timer);
    let data = null;
    if (!document.hidden) {
      if (local.used) data = localSnapshot();
      else {
        try {
          const r = await fetch(api + '/v1/hud/agent', { signal: AbortSignal.timeout(4000) });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          data = await r.json();
        } catch (e) { data = { ok: false, error: e.message }; }
        if (!alive) return;
        if (local.used) data = localSnapshot();
      }
      try { cortex.update(data); } catch (e) { console.error('Agent Cortex:', e); }
    }
    if (alive) { clearTimeout(timer); timer = setTimeout(poll, data && data.stage ? 250 : 800); }
  }
  const heard = (event) => { record(event.detail); if (local.used) cortex.update(localSnapshot()); poll(); };
  addEventListener('hud:agent', heard);
  poll();

  const instance = {
    destroy() {
      alive = false;
      clearTimeout(timer);
      removeEventListener('resize', layout);
      removeEventListener('hud:agent', heard);
      document.documentElement.style.removeProperty('--hud-cortex-bottom');
      cortex.destroy();
      slot.remove();
      if (running === instance) running = null;
    },
  };
  running = instance;
  return instance;
}
