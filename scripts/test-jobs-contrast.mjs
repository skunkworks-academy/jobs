import assert from "node:assert/strict";
import { chromium } from "playwright";
const origin = process.env.JOBS_TEST_ORIGIN || "http://127.0.0.1:4173";
// Reproduce the exact conflicting rules from the Academy brand stylesheet,
// injected AFTER page CSS as happens on production. No network dependency.
const shared = String.raw`main .hero {color:var(--swa-surface-text,var(--sk-text-primary))!important}
main .hero h1 {color:var(--swa-surface-text,var(--sk-text-primary))!important}
main .hero .lead {color:var(--swa-surface-muted,var(--sk-text-secondary))!important}
main .hero .eyebrow {color:var(--swa-surface-link,var(--sk-link))!important}
:root {--sk-text-primary:#15171a;--sk-text-secondary:#4c596b;--sk-link:#1555a9}
`;
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
try {
  for(const width of [320,375,768,1280]) for(const scheme of ["light","dark"]) {
    const page=await browser.newPage({viewport:{width,height:850},colorScheme:scheme});
    // Keep the regression deterministic even if canonical network assets are unavailable.
    await page.route("https://**/*",route=>route.abort());
    for(const path of ["/","/workspace/","/occupational-trades/","/month-1-checklist.html"]) {
      await page.goto(origin+path,{waitUntil:"load"});
      await page.addStyleTag({content:shared});
      for(const mode of ["light","dark","auto"]) {
        await page.evaluate(mode=>{const root=document.documentElement;if(mode==="auto")root.removeAttribute("data-theme");else root.setAttribute("data-theme",mode);},mode);
        const result=await page.evaluate(()=>{
          const rgb=c=>c.match(/[\d.]+/g).slice(0,3).map(Number);
          const lum=c=>rgb(c).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
          const ratio=(a,b)=>{const l=[lum(a),lum(b)].sort((x,y)=>y-x);return(l[0]+.05)/(l[1]+.05)};
          const hero=document.querySelector(".hero");
          const results=[];
          if(hero){
            // Upper bound of the Jobs radial gradient on navy; hero panel
            // has an additional translucent white overlay. Use conservative
            // maximum backgrounds, not the solid CSS background alone.
            const bg=document.body.classList.contains("jobs-page")?"rgb(13,39,111)":"rgb(3,3,58)";
            for(const el of hero.querySelectorAll("h1,h1 span,.eyebrow,.lead,.hero-panel h2,.hero-panel p,.hero-stat strong,.hero-stat span,.jobs-contents strong,.jobs-contents span")){
              results.push({text:el.textContent.trim().slice(0,45),ratio:ratio(getComputedStyle(el).color,el.closest(".hero-panel")?"rgb(33,57,123)":bg)});
            }
            for(const el of hero.querySelectorAll(".button,.btn")){
              const cs=getComputedStyle(el);
              results.push({text:el.textContent.trim().slice(0,45),ratio:ratio(cs.color,cs.backgroundColor==="rgba(0, 0, 0, 0)"?bg:cs.backgroundColor),height:el.getBoundingClientRect().height,button:true});
            }
          }
          return {results,body:getComputedStyle(document.body).backgroundColor,overflow:document.documentElement.scrollWidth-innerWidth,offenders:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+2;}).slice(0,12).map(e=>({tag:e.tagName,cls:e.className,right:e.getBoundingClientRect().right}))};
        });
        for(const item of result.results){
          assert.ok(item.ratio>=4.5,JSON.stringify({width,scheme,mode,path,item}));
          if(item.button && width<=375)assert.ok(item.height>=44,JSON.stringify(item));
        }
        if(path==="/"||path==="/workspace/"){
          const effective=mode==="auto"?scheme:mode;
          assert.equal(result.body,effective==="dark"?"rgb(14, 19, 39)":"rgb(247, 249, 252)",JSON.stringify({path,scheme,mode}));
        }
        assert.ok(result.overflow<=2,JSON.stringify({path,width,scheme,mode,overflow:result.overflow,offenders:result.offenders}));
      }
    }
    await page.close();
  }
  console.log("Contrast regression passed across four pages, four viewports, two OS schemes and three explicit theme states.");
} finally {await browser.close();}
