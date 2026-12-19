/* Adds a "show code" eye button to every code field on the page (type=password). */
(() => {
"use strict";
const css = `
.rv-wrap{position:relative;display:block}
.rv-wrap>input{padding-left:46px!important}
.rv-btn{position:absolute;left:6px;top:50%;transform:translateY(-50%);width:36px;height:36px;margin:0!important;padding:0!important;
  border:0!important;border-radius:10px!important;background:transparent!important;box-shadow:none!important;cursor:pointer;
  display:grid;place-items:center;color:inherit;opacity:.75}
.rv-btn:hover,.rv-btn:focus-visible{opacity:1;background:rgba(255,255,255,.12)!important}
.rv-btn:active{transform:translateY(-50%)!important}
.rv-btn svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}`;
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.1 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

function add(input){
  if(input.dataset.rv) return; input.dataset.rv = "1";
  const wrap = document.createElement("span");
  wrap.className = "rv-wrap";
  const cs = getComputedStyle(input);
  if(cs.flexGrow !== "0" || cs.flexBasis !== "auto"){ wrap.style.flex = input.style.flex || cs.flex; input.style.flex = ""; input.style.width = "100%"; }
  input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
  const b = document.createElement("button");
  b.type = "button"; b.className = "rv-btn";
  const set = shown => { input.type = shown ? "text" : "password"; b.innerHTML = shown ? EYE_OFF : EYE;
    b.title = shown ? "הסתרת הקוד" : "הצגת הקוד"; b.setAttribute("aria-label", b.title); b.setAttribute("aria-pressed", shown); };
  b.addEventListener("click", () => { set(input.type === "password"); input.focus(); });
  set(false); wrap.appendChild(b);
}
function run(){
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  document.querySelectorAll('input[type="password"]').forEach(add);
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
