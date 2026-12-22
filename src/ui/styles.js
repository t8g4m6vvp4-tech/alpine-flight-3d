/** Habillage des menus. Verre sombre, blanc, ambre (action), bleu glacier (information). */
export const CSS = `
.af-ui,.af-hud,.af-mm,.af-map,.af-toasts,.af-tuto{--amber:#ffb547;--ice:#9fd6ff;--ink:#0b1520;--glass:rgba(9,17,27,.66);--line:rgba(255,255,255,.14);--dim:rgba(255,255,255,.66);
 font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;font-variant-numeric:tabular-nums;color:#fff;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
.af-ui{position:absolute;inset:0;z-index:20;pointer-events:none;font-size:15px;line-height:1.3;--px:max(16px,calc(var(--sal,0px) + 4px));--pr:max(16px,calc(var(--sar,0px) + 4px));--pt:max(10px,var(--sat,0px));--pb:max(10px,calc(var(--sab,0px) - 5px))}
.af-ui *,.af-map *,.af-tuto *{box-sizing:border-box}
.af-ui button,.af-map button,.af-tuto button{appearance:none;-webkit-appearance:none;margin:0;border:0;background:none;color:inherit;font:inherit;padding:0;touch-action:manipulation;cursor:pointer;text-align:inherit}
.af-ui button:focus-visible,.af-map button:focus-visible,.af-tuto button:focus-visible,.af-ui [tabindex]:focus-visible{outline:2px solid var(--amber);outline-offset:2px}
.af-ui .ic,.af-map .ic,.af-toasts .ic{display:inline-flex;flex:none;width:22px;height:22px}.ic>svg{width:100%;height:100%;display:block}
.scr{position:absolute;inset:0;padding:var(--pt) var(--pr) var(--pb) var(--px);pointer-events:auto;opacity:0;transform:translateY(8px);transition:opacity .18s ease,transform .22s cubic-bezier(.2,.8,.3,1)}
.scr.on{opacity:1;transform:none}
.scr.shade{background:rgba(5,11,18,.5)}
.panel{background:var(--glass);border:1px solid var(--line);border-radius:20px;-webkit-backdrop-filter:blur(16px) saturate(1.25);backdrop-filter:blur(16px) saturate(1.25)}
.scroll{overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;-webkit-overflow-scrolling:touch;scrollbar-width:none}.scroll::-webkit-scrollbar{display:none}
.t1{font-size:22px;font-weight:700;letter-spacing:-.01em}.t2{font-size:16px;font-weight:600}.sub{font-size:13px;color:var(--dim)}.cap{font-size:11px;font-weight:600;color:var(--dim)}
.num{font-variant-numeric:tabular-nums}
.head{display:flex;align-items:center;gap:6px;height:44px;margin-left:-4px;text-shadow:0 1px 10px rgba(0,0,0,.45)}
.ib{display:inline-flex!important;align-items:center;justify-content:center;width:44px;height:44px;border-radius:22px;flex:none}
.ib:active{background:rgba(255,255,255,.14)}
.btn{display:inline-flex!important;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:0 18px!important;border-radius:14px;font-weight:600!important;font-size:15px!important;background:rgba(255,255,255,.1)!important;transition:transform .12s,background .12s;white-space:nowrap}
.btn:active{transform:scale(.97);background:rgba(255,255,255,.2)!important}
.btn.go{background:var(--amber)!important;color:var(--ink)!important;font-weight:700!important}.btn.go:active{background:#ffc873!important}
.btn.bad{color:#ff9d92!important}
.btn[disabled]{opacity:.4;pointer-events:none}
.btn .ic{width:20px;height:20px}

/* accueil */
.home{display:flex;flex-direction:column;justify-content:flex-end;gap:16px}
.home:before,.free:before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,11,18,.72),rgba(5,11,18,.32) 42%,rgba(5,11,18,0) 72%);pointer-events:none}
.home>*{position:relative}
.brand{margin:0 0 2px;line-height:.93;font-weight:800;letter-spacing:-.025em;font-size:clamp(44px,14vh,64px);text-shadow:0 2px 24px rgba(0,0,0,.35)}
.brand span{display:block}.brand em{font-style:normal;font-weight:300;color:var(--amber)}
.home .cta{display:flex!important;align-items:center;gap:14px;width:min(400px,100%);min-height:70px;padding:0 20px 0 18px!important;border-radius:20px;background:var(--amber)!important;color:var(--ink)!important;transition:transform .12s}
.home .cta:active{transform:scale(.98)}
.home .cta .ic{width:30px;height:30px}.home .cta b{display:block;font-size:19px;font-weight:700}.home .cta small{display:block;font-size:13px;font-weight:500;opacity:.78;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.home .cta>span:nth-child(2){flex:1;min-width:0}.home .cta .ic:last-child{width:20px;height:20px}
.dock{display:flex;gap:8px;flex-wrap:nowrap}
.dock .btn{padding:0 15px!important;background:var(--glass)!important;border:1px solid var(--line);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
@media (max-width:720px){.dock .btn{padding:0 12px!important;gap:7px;font-size:14px!important}}

/* vol libre */
.free{display:grid;grid-template-columns:minmax(0,1fr) minmax(330px,408px);gap:14px}
.free>*{position:relative;min-height:0}
.stage{display:flex;flex-direction:column;min-width:0}
.stage .sp{flex:1}
.spec{max-width:360px;margin-bottom:12px;text-shadow:0 1px 10px rgba(0,0,0,.6)}
.spec h3{margin:0;font-size:26px;font-weight:700;letter-spacing:-.02em}.spec p{margin:4px 0 10px;font-size:13px;line-height:1.35;color:rgba(255,255,255,.82)}
.bars{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;align-items:center;max-width:300px;font-size:12px;font-weight:500}
.bar{height:4px;border-radius:2px;background:rgba(255,255,255,.2);overflow:hidden}.bar i{display:block;height:100%;border-radius:2px;background:#fff;transform-origin:0 50%;transition:transform .3s cubic-bezier(.2,.8,.3,1)}
.planes{display:flex;gap:8px}
.planes button{flex:1;min-width:0;height:68px;border-radius:16px;background:var(--glass);border:1.5px solid var(--line);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:0 4px;font-size:13px;font-weight:600;white-space:nowrap;transition:border-color .15s}
.planes button[aria-checked=true]{border-color:var(--amber)}
.planes .si{width:34px;height:34px;flex:none;color:rgba(255,255,255,.8)}.planes [aria-checked=true] .si{color:var(--amber)}.planes .si svg{width:100%;height:100%}
.cfg{display:flex;flex-direction:column;overflow:hidden}
.cfg .body{flex:1;min-height:0;padding:12px 14px 4px;display:flex;flex-direction:column;gap:11px}
.cfg .foot{padding:8px 12px 12px}.cfg .foot .btn{width:100%;min-height:50px;font-size:17px!important}
.lbl{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;font-size:12px;font-weight:600;color:var(--dim)}.lbl b{color:#fff;font-weight:600;font-size:13px}
.pick{display:flex!important;width:100%;align-items:center;gap:12px;min-height:52px;padding:6px 10px 6px 14px!important;border-radius:14px;background:rgba(255,255,255,.08)!important}
.pick>span:nth-child(2){flex:1;min-width:0}.pick b{display:block;font-weight:600;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pick small{display:block;font-size:12px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.pick .ic:last-child{width:16px;height:16px;opacity:.6}
.pick small.warn,.warn{color:var(--amber)!important}
.wx{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.wx button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;height:54px;border-radius:13px;background:rgba(255,255,255,.08);border:1.5px solid transparent;font-size:11px;font-weight:500}
.wx button[aria-checked=true]{border-color:var(--amber);color:var(--amber)}
.seg{display:flex;padding:3px;border-radius:14px;background:rgba(255,255,255,.08);gap:2px}
.seg button{flex:1;min-height:44px;padding:0 8px;border-radius:11px;font-size:14px;font-weight:600;text-align:center;color:rgba(255,255,255,.8);white-space:nowrap;transition:background .15s}
.seg button[aria-checked=true]{background:rgba(255,255,255,.92);color:var(--ink)}
.chips{display:flex;gap:6px;margin-top:-6px}.chips button{flex:1;min-height:44px;font-size:12.5px;font-weight:600;color:var(--dim);text-align:center;border-radius:12px}.chips button[aria-pressed=true]{color:var(--amber)}
.sl{position:relative;height:44px;touch-action:pan-y;cursor:pointer;outline-offset:-4px!important;border-radius:10px}
.sl:before,.sl .fill,.sl .day{content:"";position:absolute;left:0;right:0;top:20px;height:4px;border-radius:2px;background:rgba(255,255,255,.2)}
.sl .fill{background:var(--amber);transform-origin:0 50%}
.sl .day{background:var(--ice);opacity:.75}
.sl .th{position:absolute;left:0;top:9px;width:26px;height:26px;border-radius:13px;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.4);will-change:transform}
.list{position:absolute;inset:0;display:flex;flex-direction:column;border-radius:inherit;background:#101c29;opacity:0;transform:scale(.985);visibility:hidden;transition:opacity .16s,transform .2s cubic-bezier(.2,.8,.3,1),visibility 0s .2s;z-index:2}
.list.on{opacity:1;transform:none;visibility:visible;transition-delay:0s}
.list .head{margin:4px 6px 0}.list .scroll{flex:1;min-height:0;padding:0 10px 12px}
.grp{padding:12px 8px 5px;font-size:12px;font-weight:600;color:var(--dim)}
.row{display:flex!important;width:100%;align-items:center;gap:12px;min-height:54px;padding:6px 10px!important;border-radius:13px}
.row:active{background:rgba(255,255,255,.1)}.row[aria-checked=true]{background:rgba(255,181,71,.13)}.row[aria-checked=true] .ic{color:var(--amber)}
.row>span:nth-child(2){flex:1;min-width:0}.row b{display:block;font-size:15px;font-weight:600}.row small{display:block;font-size:12px;color:var(--dim)}

/* missions et records */
.split{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:12px;position:absolute;left:var(--px);right:var(--pr);top:calc(var(--pt) + 50px);bottom:var(--pb)}
.split>*{min-height:0;overflow:hidden}
.tabs{display:flex;gap:4px;margin-left:auto;overflow-x:auto;touch-action:pan-x;scrollbar-width:none;max-width:68%}.tabs::-webkit-scrollbar{display:none}
.tabs button{min-height:44px;padding:0 13px;border-radius:14px;font-size:14px;font-weight:600;color:rgba(255,255,255,.75);white-space:nowrap;flex:none}.tabs button[aria-selected=true]{background:rgba(255,255,255,.14);color:#fff}
.mlist{height:100%;padding:6px}
.mlist .row .md,.big-medal{flex:none;width:28px;height:34px}.md svg,.big-medal svg{width:100%;height:100%;display:block}
.mlist .row .val{font-size:13px;color:var(--dim);white-space:nowrap}
.mdet{display:flex;flex-direction:column;height:100%}
.mdet .scroll{flex:1;min-height:0;padding:14px 16px 6px}.mdet .foot{padding:8px 12px 12px;display:flex;gap:8px}.mdet .foot .btn{flex:1}
.mdet p{margin:5px 0 10px;font-size:13.5px;line-height:1.4;color:rgba(255,255,255,.84)}
.goals{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px}
.goals div{display:flex;align-items:center;gap:7px;padding:7px 8px;border-radius:12px;background:rgba(255,255,255,.07);font-size:12.5px;font-weight:600;white-space:nowrap}.goals .md{width:20px;height:25px;flex:none}
.tbl{width:100%;border-collapse:collapse;font-size:13px}.tbl td{padding:7px 4px;border-top:1px solid rgba(255,255,255,.1)}.tbl td:last-child{text-align:right;color:var(--dim)}
.diff{display:inline-flex;gap:3px;vertical-align:1px;margin-right:6px}.diff i{width:12px;height:3px;border-radius:2px;background:rgba(255,255,255,.25)}.diff i.on{background:var(--ice)}
.empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;height:100%;padding:24px;text-align:center;color:var(--dim);font-size:14px}
.tally{display:flex;gap:16px;margin-left:auto;align-items:center;font-weight:600;font-size:15px}.tally span{display:flex;align-items:center;gap:6px}.tally .md{width:20px;height:25px}

/* réglages */
.set{position:absolute;left:var(--px);right:var(--pr);top:calc(var(--pt) + 50px);bottom:var(--pb);display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px}
.set nav{display:flex;flex-direction:column;gap:2px;min-width:158px}
.set nav button{display:flex;align-items:center;gap:11px;min-height:46px;padding:0 14px 0 12px;border-radius:14px;font-size:15px;font-weight:600;color:rgba(255,255,255,.76)}.set nav button[aria-selected=true]{background:rgba(255,255,255,.14);color:#fff}.set nav button[aria-selected=true] .ic{color:var(--amber)}.set nav .ic{width:20px;height:20px}
.set .panel{min-height:0;overflow:hidden}.set .scroll{height:100%;padding:4px 18px 14px}
.opt{display:flex;align-items:center;gap:16px;min-height:58px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.09)}.opt:last-child{border-bottom:0}
.opt>div:first-child{flex:1;min-width:0}.opt b{display:block;font-weight:600;font-size:15px}.opt small{display:block;margin-top:1px;font-size:12.5px;line-height:1.35;color:var(--dim)}
.opt .seg{flex:none;min-width:200px}.opt.col{display:block;padding:10px 0}.opt.col .seg{margin-top:8px}
.opt .slw{flex:none;display:flex;align-items:center;gap:12px;width:min(46%,280px)}.opt .slw .sl{flex:1}.opt output{width:46px;text-align:right;font-size:14px;color:rgba(255,255,255,.85)}
.sw{position:relative;flex:none;width:64px;height:44px}.sw:before{content:"";position:absolute;left:6px;top:7px;width:52px;height:30px;border-radius:15px;background:rgba(255,255,255,.22);transition:background .18s}.sw:after{content:"";position:absolute;left:9px;top:10px;width:24px;height:24px;border-radius:12px;background:#fff;transition:transform .18s cubic-bezier(.2,.8,.3,1)}
.sw[aria-checked=true]:before{background:var(--amber)}.sw[aria-checked=true]:after{transform:translateX(22px)}

/* pause, résultats, accident */
.mid{display:flex;align-items:center;justify-content:center}
.card{width:min(560px,100%);max-height:100%;padding:20px;display:flex;flex-direction:column}
.card .acts{display:flex;gap:8px;margin-top:16px;flex-wrap:wrap}.card .acts .btn{flex:1 1 auto}
.pause .card{width:min(620px,100%)}
.pause .cols{display:grid;grid-template-columns:1fr 1fr;gap:18px}.pause .btns{display:flex;flex-direction:column;gap:7px}.pause .btns .btn{justify-content:flex-start}
.pause .side{display:flex;flex-direction:column;min-width:0}.pause .kv{margin-top:14px}
.kv{display:grid;grid-template-columns:auto 1fr;gap:7px 14px;margin:0;font-size:13.5px}.kv dt{color:var(--dim)}.kv dd{margin:0;text-align:right;font-weight:600;min-width:0}
.res{display:grid;grid-template-columns:auto 1fr;gap:20px;align-items:center}.big-medal{width:84px;height:102px}
.res .v{font-size:40px;font-weight:700;letter-spacing:-.02em;line-height:1.05}.badge{display:inline-block;margin-left:10px;padding:3px 9px;border-radius:8px;background:var(--amber);color:var(--ink);font-size:12px;font-weight:700;vertical-align:8px;letter-spacing:0}

/* messages et aide */
.af-toasts{position:absolute;left:0;right:0;top:calc(var(--sat,0px) + 146px);z-index:40;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.af-toasts.menu{top:auto;bottom:calc(max(var(--sab,0px),10px) + 8px)}
.toast{display:flex;align-items:center;gap:8px;max-width:min(400px,64vw);padding:8px 14px 8px 10px;border-radius:14px;background:rgba(9,17,27,.8);border:1px solid var(--line);font-size:14px;font-weight:600;line-height:1.25;opacity:0;transform:translateY(-6px);transition:opacity .16s,transform .2s}
.toast.on{opacity:1;transform:none}.toast .ic{width:18px;height:18px;color:var(--ice)}.toast.success .ic{color:#8be3a4}.toast.warn .ic{color:var(--amber)}
.af-tuto{position:absolute;inset:0;z-index:15;pointer-events:none;font-size:14px}
.af-tuto .ring{position:absolute;left:0;top:0;border:2px solid var(--amber);border-radius:20px;animation:af-ring 1.2s ease-in-out infinite alternate}@keyframes af-ring{from{opacity:.95}to{opacity:.35}}
.af-tuto .tc{position:absolute;left:50%;top:calc(var(--sat,0px) + 76px);width:min(310px,46vw);transform:translateX(-50%);padding:12px 14px 8px;border-radius:18px;background:rgba(9,17,27,.84);border:1px solid var(--line);pointer-events:auto}
.af-tuto b{font-size:15px}.af-tuto p{margin:3px 0 4px;line-height:1.38;color:rgba(255,255,255,.86);font-size:13.5px}
.af-tuto .nav{display:flex;align-items:center;justify-content:space-between}.af-tuto .nav button{min-height:44px;min-width:64px;font-weight:600;color:var(--dim)}.af-tuto .nav button:last-child{color:var(--amber);text-align:right}
.dots{display:flex;gap:5px}.dots i{width:6px;height:6px;border-radius:3px;background:rgba(255,255,255,.28)}.dots i.on{background:#fff}
@media (max-height:400px){.pause .btns{gap:5px}.pause .btns .btn{min-height:44px}.card{padding:16px}.cfg .body{gap:6px;padding-top:8px}.cfg .foot{padding:6px 10px 10px}.cfg .foot .btn{min-height:46px}.cfg .pick{min-height:46px;padding-top:3px!important;padding-bottom:3px!important}.cfg .lbl{margin-bottom:2px}.wx button{height:46px;gap:1px}.wx .ic{width:19px;height:19px}.cfg .seg{padding:0}.spec p{margin:3px 0 8px}.brand{font-size:48px}}
@media (max-width:760px){.free{grid-template-columns:minmax(0,1fr) 346px}.planes{gap:6px}.planes button{font-size:12px}.set nav{min-width:138px}.pick b{font-size:14px}.goals div{font-size:11.5px;padding:6px 5px;gap:4px}}
@media (prefers-reduced-motion:reduce){.scr,.list,.toast,.btn,.sw:after,.bar i{transition:none!important}.af-tuto .ring{animation:none}}
`;
