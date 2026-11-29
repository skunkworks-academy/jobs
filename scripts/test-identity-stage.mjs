import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { chromium, webkit, devices } from "playwright";

const jobs="https://jobs-identity-staging.skunkworksacademy.com";
const portal="https://portal-identity-staging.skunkworksacademy.com";
const provider="https://login.microsoftonline.com/338a8916-80d9-467c-a94a-7f61d04ef7d5/oauth2/v2.0/logout";
const stage=path.resolve("_identity-stage");
const types={".html":"text/html",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".png":"image/png",".ico":"image/x-icon"};
const matrix=[["chromium",chromium,{},{}],["webkit",webkit,{},{}],["edge",chromium,{channel:"msedge"},{}],["mobile-webkit",webkit,{},devices["iPhone 13"]],["mobile-chromium",chromium,{},devices["Pixel 7"]]];
for(const [name,engine,launch,device] of matrix){
  const browser=await engine.launch({headless:true,...launch});
  try {
    const context=await browser.newContext({...device});
    // Synthetic server and IdP only. No tokens, user data or real sign-in.
    let idp=true;const sessions=new Set([portal]);let silentCount=0;let logoutCount=0;
    const trace=[];
    const diagnose=page=>{
      page.on("pageerror",e=>trace.push("pageerror: "+e.message));
      page.on("requestfailed",req=>{const u=new URL(req.url());if([jobs,portal,provider.split("/").slice(0,3).join("/")].includes(u.origin))trace.push("failed "+u.origin+u.pathname+" "+req.failure()?.errorText);});
      page.on("framenavigated",frame=>{if(frame===page.mainFrame()){try{const u=new URL(frame.url());trace.push("navigate "+u.origin+u.pathname);}catch{}}});
    };
    async function waitForAccount(page,pathname){
      try{
        await page.waitForURL(url=>url.origin===jobs&&url.pathname===pathname);
        await page.locator(".swa-global-nav__account-toggle").waitFor({state:"visible",timeout:15000});
      }catch(error){
        let state;
        try{state=await page.evaluate(()=>({path:location.pathname,flags:[...document.querySelectorAll('meta[name^="swa-identity-"]')].map(m=>m.name),runtime:!!window.SKUNKWORKS_ACADEMY_PROPERTY_SESSION,accountStatus:window.SKUNKWORKS_ACADEMY_NAV_ACCOUNT?.status,accountAuthenticated:window.SKUNKWORKS_ACADEMY_NAV_ACCOUNT?.authenticated,header:!!document.querySelector(".swa-global-nav"),signIn:document.querySelector(".swa-global-nav__sign-in")?.textContent}));}catch{}
        console.error("IDENTITY-DIAGNOSTIC "+JSON.stringify({name,pathname,silentCount,logoutCount,state,trace:trace.slice(-35)}));
        throw error;
      }
    }
    await context.route("https://**/*",async route=>{
      const req=route.request(), url=new URL(req.url()), origin=url.origin;
      if(req.url()===provider){idp=false;return route.fulfill({status:200,contentType:"text/html",body:"Signed out of simulated provider"});}
      if(![jobs,portal].includes(origin))return route.abort();
      if(url.pathname==="/session"){
        trace.push("session "+url.hostname+" authenticated="+sessions.has(origin));
        const payload=sessions.has(origin)?{authenticated:true,subject:"synthetic-subject",displayName:"Example Learner",sessionExpiresAt:new Date(Date.now()+600000).toISOString(),csrfToken:"synthetic-csrf"}:{authenticated:false};
        return route.fulfill({status:200,headers:{"Cache-Control":"no-store, private","Content-Type":"application/json"},body:JSON.stringify(payload)});
      }
      if(url.pathname==="/auth/login"){
        trace.push("login "+url.hostname+" mode="+(url.searchParams.get("mode")==="silent"?"silent":"interactive"));
        let target=new URL(url.searchParams.get("returnTo")||"/",origin);
        assert.equal(target.origin,origin);
        if(url.searchParams.get("mode")==="silent"){silentCount++;if(idp)sessions.add(origin);else target.searchParams.set("swa_sso","interaction_required");}
        else {idp=true;sessions.add(origin);}
        // Playwright routing is only guaranteed for the initial request in an HTTP
        // redirect chain. Simulate the callback as a fresh top-level document
        // navigation, so the destination is also fulfilled by this fixture.
        const destination=JSON.stringify(target.href).replaceAll("<","\\u003c");
        return route.fulfill({status:200,contentType:"text/html; charset=utf-8",headers:{"Cache-Control":"no-store"},body:"<!doctype html><meta charset=utf-8><script>location.replace("+destination+")</script>"});
      }
      if(url.pathname==="/auth/logout-all"){
        assert.equal(req.method(),"POST");assert.equal(req.headers()["x-csrf-token"],"synthetic-csrf");
        logoutCount++;sessions.clear();return route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({logoutUrl:provider})});
      }
      let pathname=url.pathname.endsWith("/")?url.pathname+"index.html":url.pathname;
      if(origin===portal && pathname==="/index.html"){
        return route.fulfill({status:200,contentType:"text/html",body:'<!doctype html><html><body><a href="'+jobs+'/workspace/">Open Jobs from signed-in portal</a></body></html>'});
      }
      const file=path.resolve(stage,"."+pathname);
      if(!file.startsWith(stage+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:"Not found"});
      return route.fulfill({status:200,contentType:types[path.extname(file)]||"application/octet-stream",body:fs.readFileSync(file)});
    });
    const p=await context.newPage();diagnose(p);
    await p.goto(portal+"/");
    await p.getByRole("link",{name:"Open Jobs from signed-in portal"}).click();
    await waitForAccount(p,"/workspace/");
    assert.equal(await p.locator(".swa-global-nav__account-toggle").getAttribute("title"),"Example Learner");
    assert.equal(silentCount,1);
    for(const route of ["/","/occupational-trades/","/month-1-checklist.html","/workspace/"]){
      await p.goto(jobs+route);
      await waitForAccount(p,route);
    }
    assert.equal(silentCount,1);
    await p.locator(".swa-global-nav__account-toggle").click();
    await p.getByRole("menuitem",{name:"Sign out of connected Academy sites"}).click();
    await p.waitForURL(provider);
    assert.equal(logoutCount,1);assert.equal(sessions.size,0);
    await p.goto(jobs+"/workspace/");
    await p.locator(".swa-global-nav__sign-in").waitFor({state:"visible"});
    assert.equal(silentCount,1,"No rebootstrap in signed-out tab");
    // New tab attempts exactly once and returns to the requested route on interaction_required.
    const second=await context.newPage();diagnose(second);
    await second.goto(jobs+"/occupational-trades/");
    await second.waitForFunction(()=>sessionStorage.getItem("swa-sso-attempted-v1")==="1");
    await second.waitForURL(url=>url.origin===jobs&&url.pathname==="/occupational-trades/"&&!url.searchParams.has("swa_sso"));
    await second.getByRole("link",{name:"Sign in and return to this Academy page"}).waitFor({state:"visible"});
    assert.equal(new URL(second.url()).pathname,"/occupational-trades/");
    assert.equal(silentCount,2);
    await second.getByRole("link",{name:"Sign in and return to this Academy page"}).click();
    await waitForAccount(second,"/occupational-trades/");
    assert.equal(new URL(second.url()).pathname,"/occupational-trades/");
    await context.close();
    console.log("PASS "+name+" — synthetic portal-to-Jobs SSO, all routes, logout and interaction fallback");
  } finally {await browser.close();}
}
