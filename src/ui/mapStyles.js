export const MAP_CSS = `
.af-mm{position:absolute;left:calc(var(--sal,0px) + 8px);top:calc(var(--sat,0px) + 8px);width:120px;height:120px;z-index:11;padding:0;border:0;appearance:none;-webkit-appearance:none;border-radius:20px;overflow:hidden;background:#16222d;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .18s,visibility 0s .18s;touch-action:manipulation;contain:strict}
.af-mm.on{opacity:.9;visibility:visible;pointer-events:auto;transition-delay:0s}
.af-mm:after{content:"";position:absolute;inset:0;border-radius:inherit;border:1px solid rgba(255,255,255,.28)}
.af-mm:active{opacity:1}.af-mm:focus-visible{outline:2px solid #ffb547;outline-offset:2px}
.af-map{position:absolute;inset:0;z-index:30;background:#16222d;display:none;pointer-events:auto;touch-action:none;font-size:15px}
.af-map.on{display:block}
.af-map canvas{position:absolute;inset:0;touch-action:none}
.af-map .mbar{position:absolute;top:max(10px,var(--sat,0px));left:max(12px,calc(var(--sal,0px) + 4px));right:max(12px,calc(var(--sar,0px) + 4px));display:flex;justify-content:space-between;pointer-events:none}
.af-map .mbar button{pointer-events:auto;display:flex!important;align-items:center;gap:8px;height:44px;padding:0 16px 0 12px!important;border-radius:22px;background:rgba(9,17,27,.8)!important;border:1px solid var(--line)!important;font-weight:600!important}
.af-map .ic{width:20px;height:20px}
.af-map .fiche{position:absolute;right:max(12px,calc(var(--sar,0px) + 4px));bottom:max(12px,var(--sab,0px));width:300px;padding:14px 16px 12px;border-radius:20px;background:rgba(9,17,27,.96);border:1px solid var(--line);opacity:0;visibility:hidden;transform:translateY(10px);transition:opacity .16s,transform .2s,visibility 0s .2s}
.af-map .fiche.on{opacity:1;visibility:visible;transform:none;transition-delay:0s}
.fiche h3{margin:0 40px 0 0;font-size:17px;font-weight:700;line-height:1.2}.fiche>p{margin:3px 0 10px;font-size:13px;color:var(--dim)}
.fiche dl{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;margin:0 0 12px;font-size:13.5px}.fiche dt{color:var(--dim)}.fiche dd{margin:0;text-align:right;font-weight:600}
.fiche .go{width:100%;min-height:46px;border-radius:14px;background:var(--amber)!important;color:var(--ink)!important;font-weight:700!important;text-align:center!important}.fiche .go.off{background:rgba(255,255,255,.14)!important;color:#fff!important}
.fiche .x{position:absolute;right:4px;top:4px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:var(--dim)!important}
`;
