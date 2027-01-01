const C = window.CONFIG, $ = id => document.getElementById(id), clip = $("clip");
const show = (id, on) => { $(id).hidden = !on; };
const hint = t => { show("hint", !!t); if (t) $("hint").firstElementChild.textContent = t; };
$("tag").textContent = C.tagline;
document.title = `${C.company}, ${C.place}`;

// ---- buttons
const digits = s => s.replace(/[^\d+]/g, "");
C.calls.forEach((c, i) => {
  const a = document.createElement("a"), i2 = document.createElement("i"), d = document.createElement("div"), l = document.createElement("span"), n = document.createElement("b");
  i2.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02z"/></svg>';
  l.textContent = c.label; n.textContent = c.phone; d.append(l, n);
  a.href = "tel:" + digits(c.phone); a.setAttribute("aria-label", `Call ${c.label}, ${c.phone}`); a.append(i2, d);
  if (!i) a.className = "main"; $("calls").append(a);
});
if (C.textNumber) $("text").href = "sms:" + digits(C.textNumber); else show("text", false);
if (C.quoteUrl) $("quote").href = C.quoteUrl; else show("quote", false);
show("btns2", !!(C.textNumber || C.quoteUrl));

// ---- reviews: scroll while the clip plays, pause with it, swipe-free loop
const track = $("track"), list = C.reviews || [];
function card(r) {
  const f = document.createElement("figure"), q = document.createElement("blockquote"), c = document.createElement("figcaption");
  q.textContent = r.text;
  if (r.stars) { const s = document.createElement("span"); s.className = "st"; s.textContent = "★".repeat(r.stars) + " "; s.setAttribute("aria-label", r.stars + " stars"); c.append(s); }
  c.append(r.name); f.append(q, c); return f;
}
if (list.length) for (let k = 0; k < Math.max(2, Math.ceil(8 / list.length) + 1); k++) list.forEach(r => { const f = card(r); if (k) f.setAttribute("aria-hidden", "true"); track.append(f); });
else show("reviews", false);
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
let x = 0, last = 0;
(function roll(t) {
  const dt = Math.min(50, t - last || 0); last = t;
  if (!calm && !clip.paused) { x = (x + dt / 1000 * 280 / C.secondsPerReview) % (280 * list.length || 1); track.style.transform = `translateX(${-x}px)`; }
  requestAnimationFrame(roll);
})(0);
const dock = () => { document.documentElement.style.setProperty("--dock", $("dock").offsetHeight + "px"); dispatchEvent(new Event("resize")); };
new ResizeObserver(dock).observe($("dock")); dock();

// ---- transparency, shared by both views
// The clip is stacked: picture on top, its transparency (white = solid) underneath.
const CUT = `vec4 cut(sampler2D m,vec2 v,float up){float y=up>.5?1.-v.y:v.y;vec2 c=vec2(v.x,y*.5),k=vec2(v.x,y*.5+.5);if(up>.5){c.y=1.-c.y;k.y=1.-k.y;}return vec4(texture2D(m,c).rgb,smoothstep(.06,.94,texture2D(m,k).r));}
vec4 soft(sampler2D m,vec2 v,float up,float b){if(b<.001)return cut(m,v,up);vec3 c=vec3(0.);float a=0.,n=0.;
for(int i=-3;i<=3;i++)for(int j=-3;j<=3;j++){vec2 o=vec2(float(i),float(j)*1.3)*b;float w=exp(-float(i*i+j*j)*.16);vec4 s=cut(m,clamp(v+o,.004,.996),up);c+=s.rgb*s.a*w;a+=s.a*w;n+=w;}
return vec4(c/max(a,.001),a/n);}`;

// ---- playback
let mode = null, ar = null, stuck;
// ---- sound. Once the camera is on, browsers let a page speak without a tap. Try the video's own sound first,
// then the same voice through Web Audio. Only if a phone refuses both does the visitor tap the door to open it.
let voice = null, how = null, src = null, wantMute = false;
const ready = (async () => {
  const wait = new Promise(k => { if (clip.readyState > 3) k(); clip.addEventListener("canplaythrough", k, { once: true }); setTimeout(k, 8000); });
  clip.load();
  await Promise.all([wait, fetch("media/voice.mp3").then(q => q.arrayBuffer()).then(b => { voice = b; }).catch(() => {})]);
})();
const ctx = window.AudioContext || window.webkitAudioContext ? new (window.AudioContext || window.webkitAudioContext)() : null;
const gain = ctx && ctx.createGain(); if (gain) gain.connect(ctx.destination);
let buf = null;
const stopVoice = () => { if (src) { try { src.stop(); } catch (e) {} src = null; } };
const syncVoice = () => { if (how !== "ctx") return; stopVoice(); if (clip.paused || !buf || clip.currentTime >= buf.duration) return; src = ctx.createBufferSource(); src.buffer = buf; src.connect(gain); src.start(0, clip.currentTime); };
for (const e of ["playing", "seeked"]) clip.addEventListener(e, syncVoice);
for (const e of ["pause", "ended", "waiting"]) clip.addEventListener(e, stopVoice);
async function getSound() {
  if (how || !C.hasSound) return true;
  clip.muted = false;
  try { await clip.play(); how = "clip"; return true; } catch (e) { clip.muted = true; }
  if (ctx && voice) {
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    if (!buf) buf = await ctx.decodeAudioData(voice.slice(0)).catch(() => null);
    ctx.resume().catch(() => {}); await new Promise(k => setTimeout(k, 150));
    if (buf && ctx.state === "running") { how = "ctx"; return true; }
  }
  return false;
}
const volume = v => { if (how === "ctx") gain.gain.value = wantMute ? 0 : v; else try { clip.volume = v; } catch (e) {} };
let asking = false;
async function play() {
  await ready;
  if (asking) return;
  if (await getSound()) { hint(""); return clip.play().catch(() => {}); }
  asking = true; clip.pause(); if (clip.currentTime < 0.9) clip.currentTime = 0.9; hint("Tap the door to open it");
}
addEventListener("pointerup", () => { if (!asking) return; asking = false; if (ctx) ctx.resume(); clip.muted = false; how = "clip"; hint(""); clip.play(); });
const soundLabel = () => { $("sound").textContent = wantMute ? "Sound off" : "Sound on"; };
$("sound").onclick = () => { wantMute = !wantMute; if (how === "ctx") gain.gain.value = wantMute ? 0 : 1; else clip.muted = wantMute; soundLabel(); };
$("again").onclick = () => { clip.currentTime = 0; show("again", false); play(); };
// ---- closing page: fades in when the video ends, or if they lower the phone during its last seconds
$("endh").textContent = C.specialsText; $("deal").firstElementChild.textContent = C.specialsButton; $("deal").href = C.specialsUrl;
C.address.forEach((t, i) => { if (i) $("map").append(document.createElement("br")); $("map").append(t); });
$("map").href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(C.company + ", " + C.address.join(", "));
ready.then(() => { new Image().src = "media/home.jpg"; });
let done = false;
function finish() {
  if (done) return; done = true;
  clip.pause(); document.querySelector("#calls .main").classList.remove("ring"); hint(""); show("tools", false); show("end", true); $("end").offsetWidth; $("end").classList.add("in");
  // The camera has done its job: switch it off once the page has covered it.
  setTimeout(() => { if (done && ar) { try { ar.renderer.setAnimationLoop(null); ar.stop(); } catch (e) {} ar = null; } }, 1100);
}
$("replay").onclick = () => {
  if (ar) { try { ar.renderer.setAnimationLoop(null); ar.stop(); } catch (e) {} ar = null; }
  done = false; clip.currentTime = 0; $("end").classList.remove("in"); show("end", false); show("tools", true);
  if (mode === "flat") play(); else watchFlat();
};
clip.onended = finish;
function begin() { show("home", false); show("tools", true); show("sound", C.hasSound); soundLabel(); }
const flatKeyer = () => {
  const gl = $("fc").getContext("webgl", { premultipliedAlpha: false, alpha: true });
  if (!gl) { clip.style.cssText = ""; $("flat").replaceChildren(clip); clip.style.cssText = "max-width:100%;max-height:100%"; return; }
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}"));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `precision mediump float;varying vec2 v;uniform sampler2D m;${CUT}void main(){gl_FragColor=cut(m,v,0.);}`));
  gl.linkProgram(p); gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0,1,0,0,1,1,1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(p, "p"), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  let sized = false;
  (function draw() {
    if (clip.readyState > 1) {
      if (!sized) { $("fc").width = clip.videoWidth; $("fc").height = clip.videoHeight / 2; gl.viewport(0, 0, clip.videoWidth, clip.videoHeight / 2); sized = true; }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, clip); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    requestAnimationFrame(draw);
  })();
};
function watchFlat(msg, auto) {
  if (mode === "flat") return;
  mode = "flat"; clearTimeout(stuck);
  if (ar) { try { ar.renderer.setAnimationLoop(null); ar.stop(); } catch (e) {} }
  begin(); show("flatbtn", false); show("flat", true); flatKeyer(); hint(msg || ""); if (msg) setTimeout(() => { if (!asking) hint(""); }, 4000);
  play();
}
$("nocam").onclick = $("flatbtn").onclick = () => watchFlat();

const go = async auto => {
  begin(); mode = "ar"; hint("Point at the door");
  let tracking = false;
  try {
    const { THREE, MindARThree } = await import("./vendor/ar.js");
    if (mode !== "ar") return;
    await window.CAM;
    ar = new MindARThree({ container: $("ar"), imageTargetSrc: "media/target.mind?v=2", uiLoading: "no", uiScanning: "no", uiError: "no", filterMinCF: 0.001, filterBeta: 0.01, missTolerance: 10 });
    const tex = new THREE.VideoTexture(clip);
    // The scene covers the garage in the logo and leaves SCAN THE DOOR showing underneath.
    const W = 960 / 860, H = 740 / 860;
    // Big: more than twice the logo's width, and at least as wide as the screen however far away the phone is.
    // The clip has clear margins, so 1.12 puts the garage itself edge to edge.
    // The driveway stays on the logo's floor line whatever the size.
    const PLACE = [[2.1, -0.444]], MOST = 1.12, LEAST = 1;
    const stands = [], fade = { value: 0 }, drift = new THREE.Vector3(), was = new THREE.Vector3();
    let then = 0;
    PLACE.forEach(([size, floor], i) => {
      const a = ar.addAnchor(i);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W * size, H * size), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { m: { value: tex }, gone: fade },
        vertexShader: "varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: `varying vec2 v;uniform sampler2D m;uniform float gone;${CUT}void main(){gl_FragColor=soft(m,v,1.,gone*.016);gl_FragColor.a*=1.-smoothstep(.15,1.,gone);if(gl_FragColor.a<.02)discard;}` }));
      mesh.position.set(0, floor + H * size / 2, 0.002);
      const fit = (st, k) => {
        const box = $("ar").clientWidth, px = W * size * st.scale.x * ar.camera.projectionMatrix.elements[0] / -st.position.z * ar.renderer.domElement.clientWidth / 2;
        if (!(px > 0)) return;
        const f = Math.max(LEAST * box, Math.min(MOST * box, px)) / px, now = mesh.scale.x + (f - mesh.scale.x) * k;
        mesh.scale.set(now, now, 1); mesh.position.y = floor + H * size * now / 2;
        mesh.position.x += (-0.6 * st.position.x / st.scale.x - mesh.position.x) * k;   // lean toward the middle of the screen so nothing is cut off
      };
      const stand = new THREE.Group(); stand.add(mesh); stand.visible = false; ar.scene.add(stand); stands.push([a.group, stand, fit]);
      a.onTargetFound = () => { window.arTarget = i; tracking = true; clearTimeout(stuck); hint(""); show("flatbtn", false); if (!clip.ended && !done) play(); };
      a.onTargetLost = () => { tracking = false; if (!done) hint("Point back at the logo"); };
    });
    await ready;
    await ar.start();
    if ($("cam")) $("cam").remove();
    if (mode !== "ar") { ar.stop(); return; }
    // Place, size and roll are measured well; tilt is jumpier.
    // Keep most of the scene facing the viewer, let a little of the tilt through, and smooth it.
    const TILT = 0.35, p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), x = new THREE.Vector3(), face = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
    ar.renderer.setAnimationLoop(now => {
      const dt = Math.min(0.05, (now - then) / 1000 || 0); then = now;
      const on = stands.some(([g]) => g.visible);
      fade.value = Math.max(0, Math.min(1, fade.value + (on ? -dt / 0.45 : dt / 0.7)));
      volume(1 - fade.value);
      if (!on && fade.value >= 1 && !clip.paused) { clip.pause(); if (closing()) finish(); }
      for (const [g, st, fit] of stands) {
        if (g.visible) {
          g.matrix.decompose(p, q, s); x.set(1, 0, 0).applyQuaternion(q);
          face.setFromAxisAngle(Z, Math.atan2(x.y, x.x)).slerp(q, TILT);
          const k = st.visible ? 0.45 : 1;
          st.position.lerp(p, k); st.scale.lerp(s, k); st.quaternion.slerp(face, k); fit(st, k === 1 ? 1 : 0.12);
        }
        else if (st.visible) { st.position.addScaledVector(drift, dt); drift.multiplyScalar(Math.pow(0.05, dt)); if (fade.value >= 1) st.visible = false; }
        if (g.visible) { if (st.visible && dt) drift.subVectors(st.position, was).divideScalar(dt); was.copy(st.position); st.visible = true; }
      }
      ar.renderer.render(ar.scene, ar.camera);
    });
    if (!tracking) hint("Point at the door");
    stuck = setTimeout(() => show("flatbtn", true), 6000);
  } catch (e) { console.warn("AR unavailable", e); ar = null; watchFlat("No camera, so here’s the video", auto); }
};
$("start").onclick = () => go(false);
if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) go(true);

// ---- closing screen: tapping the scene dials the first number in config.js
const CLOSE_AT = 16.8, main = document.querySelector("#calls .main");
const closing = () => !$("tools").hidden && (clip.ended || clip.currentTime >= CLOSE_AT);
for (const id of ["ar", "flat"]) $(id).addEventListener("click", () => { if (closing()) main.click(); });
clip.addEventListener("timeupdate", () => main.classList.toggle("ring", closing() && !done));

