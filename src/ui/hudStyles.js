export const HUD_CSS = `
.af-hud{position:absolute;inset:0;z-index:5;pointer-events:none;overflow:hidden;contain:strict;opacity:0;visibility:hidden;transition:opacity .18s,visibility 0s .18s;font-size:12px;font-weight:600;line-height:1}
.af-hud.on{opacity:1;visibility:visible;transition-delay:0s}
.af-hud canvas{display:block}
.hg{background:rgba(9,17,27,.56)}
.h-strip{position:absolute;left:0;top:0;width:300px;height:92px;border-radius:24px;transform-origin:0 0}
.h-strip canvas{position:absolute;left:100px;top:0}
.h-col{position:absolute;top:0;width:92px;height:92px;text-align:left}
.h-l{left:12px}.h-r{left:213px}
.h-col>*{position:absolute;left:0;white-space:nowrap}
.h-big{top:11px;font-size:27px;font-weight:700;letter-spacing:-.02em}
.h-u{top:40px;font-size:11px;color:rgba(255,255,255,.72)}
.h-a{top:59px;font-size:12.5px}.h-b{top:75px;font-size:12.5px}
.h-l .h-big.low{color:#ffb547}.h-l .h-big.crit{color:#ff8a80}
.h-pw{position:absolute;left:50px;top:63px;width:36px;height:4px;border-radius:2px;background:rgba(255,255,255,.22);overflow:hidden}.h-pw i{display:block;height:100%;background:#fff;transform-origin:0 50%}
.h-pw.ab i{background:#ffb547}.h-a.ab{color:#ffb547}
.h-a.g2,.h-b.g2{color:#ffb547}
.h-st{position:absolute;left:0;top:0;width:300px;display:flex;justify-content:center;gap:5px;transform-origin:50% 100%}
.h-st span{display:none;flex:none;white-space:nowrap;padding:4px 8px;border-radius:8px;background:rgba(9,17,27,.56);font-size:10.5px;letter-spacing:.02em}.h-st span.on{display:block}.h-st .amb{color:#ffb547}
.h-top{position:absolute;left:50%;top:calc(var(--sat,0px) + 6px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:4px;width:max-content}
.h-tape{border-radius:12px;padding:0 0 2px;overflow:hidden}
.h-line{display:none;align-items:center;gap:8px;height:24px;padding:0 11px;border-radius:12px;font-size:12.5px;white-space:nowrap;max-width:380px}.h-line.on{display:flex}
.h-line b{font-weight:600;overflow:hidden;text-overflow:ellipsis;min-width:0}.h-line span{flex:none;color:rgba(255,255,255,.8)}.h-line .n{color:#fff;min-width:46px;text-align:right}
.h-nav:before{content:"";flex:none;width:7px;height:7px;transform:rotate(45deg);background:var(--c,#9fd6ff);border-radius:1px}
.h-nav.mis{--c:#ffb547}
.h-al{display:flex;flex-direction:column;align-items:center;gap:4px;margin-top:3px}
.h-al span{display:none;padding:8px 15px;border-radius:10px;font-size:16px;font-weight:800;letter-spacing:.03em;white-space:nowrap}.h-al span.on{display:block}
.h-al .crit{background:#e5342b;color:#fff;animation:h-blink .5s steps(1) infinite alternate}.h-al .warn{background:#ffb547;color:#1a1204!important}
@keyframes h-blink{0%{opacity:1}100%{opacity:.72}}
.h-cd{position:absolute;left:50%;top:38%;margin-left:-80px;width:160px;text-align:center;font-size:76px;font-weight:800;opacity:0;text-shadow:0 2px 18px rgba(0,0,0,.5)}.h-cd.on{opacity:1}
.h-fps{position:absolute;left:calc(var(--sal,0px) + 8px);top:calc(var(--sat,0px) + 134px);display:none;font-size:11px;font-weight:600;white-space:nowrap;padding:4px 7px;border-radius:9px;background:rgba(9,17,27,.56)}.h-fps.on{display:block}
.h-vv,.h-bs{position:absolute;left:0;top:0;width:36px;height:24px;margin:-12px 0 0 -18px;display:none}.h-vv.on,.h-bs.on{display:block}.h-vv{will-change:transform}
.af-show{position:absolute;left:50%;top:var(--sat,0px);width:64px;height:44px;margin-left:-32px;z-index:12;appearance:none;border:0;background:none;padding:0;pointer-events:auto;display:none;touch-action:manipulation}.af-show.on{display:block}
.af-show:after{content:"";position:absolute;left:18px;right:18px;top:9px;height:4px;border-radius:2px;background:rgba(255,255,255,.55);box-shadow:0 0 3px rgba(0,0,0,.4)}
@media (max-width:720px){.h-line{font-size:11.5px;padding:0 9px;gap:6px;max-width:372px}.h-al span{font-size:14px;padding:7px 12px}}
@media (prefers-reduced-motion:reduce){.h-al .crit{animation:none}}
`;
