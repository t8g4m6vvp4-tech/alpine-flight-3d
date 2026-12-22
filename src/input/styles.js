export const CSS = `
.afi{position:absolute;inset:0;z-index:10;overflow:hidden;pointer-events:none;color:#fff;contain:strict;
 --amber:#ffb547;--glass:rgba(9,16,25,.62);--line:rgba(255,255,255,.42);--o:.55;
 font:600 8.5px/1 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;letter-spacing:.04em;
 -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;touch-action:none;
 opacity:0;visibility:hidden;transition:opacity .18s,visibility 0s .18s}
.afi *{touch-action:none;-webkit-user-select:none;user-select:none;-webkit-user-drag:none}
.afi.on{opacity:1;visibility:visible;transition:opacity .18s}
.afi-look,.afi-zone{position:absolute;left:0;top:0}
.afi-look{width:100%;height:100%}
.afi.on .afi-look,.afi.on.touch .afi-zone,.afi.on.touch .afi-c:not(.gone){pointer-events:auto}
.afi-c{position:absolute;left:0;top:0;opacity:0;transition:opacity .16s;outline:none}
.afi.touch .afi-c{opacity:var(--o)}
.afi.touch.dim .afi-c{opacity:calc(var(--o)*.55)}
.afi.touch .afi-c.act,.afi.touch .afi-c.lit{opacity:min(1,calc(var(--o) + .35))}
.afi-c.gone{display:none}
.afi-pad{position:absolute}
.afi-c svg{display:block;overflow:visible}
.afi-b{border-radius:14px;color:#fff}
.afi-b>i{position:absolute;inset:0;border-radius:inherit;background:var(--glass);border:1px solid var(--line);box-sizing:border-box}
.afi-b.act>i{background:rgba(48,66,88,.8);border-color:#fff}
.afi-b.lit{color:var(--amber)}.afi-b.lit>i{border-color:var(--amber)}
.afi-b>svg{position:absolute;left:50%;top:50%;width:24px;height:24px;margin:-12px 0 0 -12px}
.afi-b.lab>svg{margin-top:-19px}
.afi-b>b{position:absolute;left:0;right:0;bottom:6px;text-align:center;font-weight:600}
.afi-b>u{position:absolute;left:0;right:0;bottom:6px;display:flex;justify-content:center;gap:3px}
.afi-b>u span{width:9px;height:3px;border-radius:2px;background:currentColor;opacity:.28}
.afi-b>u span.on{opacity:1}
.afi-flap{transform-origin:16.6px 10.6px;transition:transform .25s}
.afi-b.mov>svg{animation:afi-mov .5s ease-in-out infinite alternate}
@keyframes afi-mov{to{opacity:.25}}
.afi-ring{position:absolute!important;left:-5px!important;top:-5px!important;width:50px!important;height:50px!important;margin:0!important;transform:rotate(-90deg);opacity:0}
.afi-ring circle{fill:none;stroke:var(--amber);stroke-width:3;stroke-dasharray:100;stroke-dashoffset:100}
.afi-b.hold .afi-ring{opacity:1}
.afi-knob{will-change:transform}
.afi-t text,.afi-r text{fill:#fff;font:600 8.5px -apple-system,BlinkMacSystemFont,system-ui,sans-serif;text-anchor:middle}
.afi-handle{position:absolute;left:3px;top:0;width:50px;height:30px;border-radius:9px;background:rgba(236,242,248,.94);color:#0b1520;
 font-size:14px;font-weight:700;letter-spacing:0;line-height:30px;text-align:center;font-variant-numeric:tabular-nums;will-change:transform}
.afi-t.ab .afi-handle{background:var(--amber)}
.afi-fill{position:absolute;left:20px;top:14px;width:16px;height:204px;overflow:hidden;border-radius:8px}
.afi-fill>i{position:absolute;inset:0;background:rgba(255,255,255,.5);transform-origin:50% 100%;will-change:transform}
.afi-t.ab .afi-fill>i{background:var(--amber)}
.afi-t .pc{display:none}.afi-t.hasab .pc{display:block}
.afi-rk{position:absolute;left:58px;top:6px;width:40px;height:38px;border-radius:11px;background:rgba(236,242,248,.9);will-change:transform}
.afi-rk:after{content:"";position:absolute;left:19px;top:10px;width:2px;height:18px;border-radius:1px;background:#0b1520;opacity:.6}
.afi-s{border-radius:50%}
.afi-s.back{transition:opacity .16s,transform .22s cubic-bezier(.2,.8,.3,1)}
.afi-sk{position:absolute;left:46px;top:46px;width:56px;height:56px;border-radius:50%;box-sizing:border-box;border:1.5px solid #fff;
 background:radial-gradient(circle at 50% 38%,rgba(236,242,248,.62),rgba(150,168,188,.42));will-change:transform}
.afi.edit{z-index:1000;opacity:1;visibility:visible;background:rgba(6,12,20,.86);pointer-events:auto;transition:none}
.afi.edit .afi-look,.afi.edit .afi-zone{display:none}
.afi.edit .afi-c{pointer-events:auto;opacity:max(.25,var(--o))}
.afi.edit .afi-c:not(.gone):after{content:"";position:absolute;inset:-5px;border:1.5px dashed rgba(255,181,71,.6);border-radius:16px;pointer-events:none}
.afi.edit .afi-s:after{border-radius:50%!important}
.afi.edit .afi-c.act:after{border:1.5px solid var(--amber)}
.afi-map{position:absolute;box-sizing:border-box;border:1px dashed rgba(255,255,255,.25);border-radius:12px;color:rgba(255,255,255,.55);
 display:flex;align-items:center;justify-content:center;font-size:12px;letter-spacing:0}
.afi-ed{position:absolute;left:50%;transform:translateX(-50%);width:276px;box-sizing:border-box;padding:12px 14px;border-radius:16px;
 background:rgba(14,24,36,.96);border:1px solid rgba(255,255,255,.18);font-size:13px;font-weight:500;letter-spacing:0;line-height:1.3;pointer-events:auto}
.afi-ed p{margin:0 0 6px;color:rgba(255,255,255,.72);font-size:12px}
.afi-row{display:flex;align-items:center;gap:10px;min-height:38px}
.afi-row>span:first-child{width:58px}
.afi-row output{width:40px;text-align:right;font-variant-numeric:tabular-nums}
.afi-sl{position:relative;flex:1;height:38px}
.afi-sl:before{content:"";position:absolute;left:0;right:0;top:18px;height:3px;border-radius:2px;background:rgba(255,255,255,.28)}
.afi-sl i{position:absolute;left:0;top:8px;width:22px;height:22px;border-radius:50%;background:#fff}
.afi-ed button{appearance:none;border:1px solid rgba(255,255,255,.28);background:transparent;color:#fff;font:600 13px/1 inherit;font-family:inherit;
 height:44px;flex:1;border-radius:11px;padding:0 6px}
.afi-ed button[aria-pressed=true]{border-color:var(--amber);color:var(--amber)}
.afi-ed button.ok{background:var(--amber);border-color:var(--amber);color:#1a1204}
.afi-ed button:active{background:rgba(255,255,255,.14)}
.afi-ed button:focus-visible,.afi-sl:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
.afi-probe{position:absolute;visibility:hidden;width:0;height:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
@media (prefers-reduced-motion:reduce){.afi,.afi-c,.afi-s.back,.afi-flap{transition:none}}
`;
